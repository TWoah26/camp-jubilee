import { createAdminClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { SquareClient, SquareEnvironment } from "square";
import { createHmac } from "crypto";
import { sendEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

const squareClient = new SquareClient({
  token: process.env.SQUARE_ACCESS_TOKEN,
  environment: process.env.SQUARE_ENVIRONMENT === "production" ? SquareEnvironment.Production : SquareEnvironment.Sandbox,
});

// Verify Square's HMAC-SHA256 signature to ensure the event is authentic.
// Square signs with: HMAC-SHA256(notificationUrl + rawBody, signatureKey) → base64
function verifySquareSignature(rawBody: string, signature: string, notificationUrl: string): boolean {
  const key = process.env.SQUARE_WEBHOOK_SIGNATURE_KEY ?? "";
  if (!key) {
    if (process.env.SQUARE_ENVIRONMENT === "production") {
      console.error("SQUARE_WEBHOOK_SIGNATURE_KEY is not set — rejecting webhook");
      return false;
    }
    // Allow sandbox without a key configured
    return true;
  }
  const hmac = createHmac("sha256", key);
  hmac.update(notificationUrl + rawBody);
  const expected = hmac.digest("base64");
  return expected === signature;
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-square-hmacsha256-signature") ?? "";
    const notificationUrl = `${process.env.NEXT_PUBLIC_APP_URL}/api/payments/square-webhook`;

    if (!verifySquareSignature(rawBody, signature, notificationUrl)) {
      console.warn("Square webhook: invalid signature");
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    const event = JSON.parse(rawBody);

    // We only care about payment.updated where status is COMPLETED
    if (event.type !== "payment.updated") {
      return NextResponse.json({ ok: true, skipped: event.type });
    }

    const payment = event.data?.object?.payment;
    if (payment?.status !== "COMPLETED") {
      return NextResponse.json({ ok: true, skipped: `status:${payment?.status}` });
    }

    const orderId = payment?.orderId;

    if (!orderId) {
      return NextResponse.json({ ok: true, skipped: "no_order_id" });
    }

    const admin = await createAdminClient();

    // Idempotency check — if the browser redirect already processed this order, skip
    const { data: existing } = await admin
      .from("store_transactions")
      .select("id")
      .eq("square_order_id", orderId)
      .limit(1);

    if (existing && existing.length > 0) {
      return NextResponse.json({ ok: true, skipped: "already_processed" });
    }

    // Fetch the order from Square to read metadata (allocations stored at link creation time)
    const orderResult = await squareClient.orders.get({ orderId });
    const order = orderResult.order;
    const metadata = order?.metadata ?? {};
    const type = metadata.type;
    const parentId = metadata.parent_id;
    const allocationsStr = metadata.allocations;

    if (type === "store_credit_multi" && allocationsStr && parentId) {
      const allocations = allocationsStr.split(",").map((pair: string) => {
        const [camper_id, amountStr] = pair.split(":");
        return { camper_id, amount: parseFloat(amountStr) };
      }).filter((a: { camper_id: string; amount: number }) => a.camper_id && a.amount > 0);

      if (allocations.length === 0) {
        console.error("Square webhook: store_credit_multi with empty allocations", { orderId });
        return NextResponse.json({ ok: true, skipped: "empty_allocations" });
      }

      const errors: string[] = [];
      await Promise.all(allocations.map(async ({ camper_id, amount }: { camper_id: string; amount: number }) => {
        // Insert transaction record first (this is what the idempotency check looks for)
        const { error: txError } = await admin.from("store_transactions").insert({
          camper_id,
          amount,
          type: "credit",
          note: "Parent top-up",
          payment_method: "square",
          staff_id: parentId,
          square_order_id: orderId,
        });
        if (txError) {
          errors.push(`tx:${camper_id}: ${txError.message}`);
          return;
        }
        // Atomic balance increment via Postgres function — avoids read-modify-write race
        const { error: balError } = await admin.rpc("add_store_balance", {
          p_camper_id: camper_id,
          p_amount: amount,
        });
        if (balError) errors.push(`bal:${camper_id}: ${balError.message}`);
      }));

      if (errors.length > 0) {
        console.error("Square webhook store credit errors:", errors);
        return NextResponse.json({ error: errors.join("; ") }, { status: 500 });
      }

      // Send confirmation email to parent for each camper
      try {
        const { data: parent } = await admin.from("users").select("name, email").eq("id", parentId).single();
        const { data: template } = await admin.from("email_templates").select("subject, body").eq("key", "store_credit_added").single();
        if (parent?.email && template) {
          const camperIds = allocations.map((a: { camper_id: string }) => a.camper_id);
          const { data: campers } = await admin.from("campers").select("id, first_name, store_balance").in("id", camperIds);
          for (const alloc of allocations) {
            const camper = campers?.find((c: any) => c.id === alloc.camper_id);
            if (!camper) continue;
            await sendEmail({
              to: parent.email,
              subject: template.subject,
              body: template.body,
              vars: {
                parent_name: parent.name ?? "there",
                camper_name: camper.first_name,
                session_name: "",
                session_dates: "",
                amount_added: `$${alloc.amount.toFixed(2)}`,
                new_balance: `$${(camper.store_balance ?? 0).toFixed(2)}`,
              },
            });
          }
        }
      } catch (e) {
        console.error("Webhook store credit email failed:", e);
      }

      console.log(`Square webhook: applied store credit for order ${orderId}`, allocations);
      return NextResponse.json({ ok: true, applied: allocations.length });
    }

    if (type === "registration_deposit" && metadata.registration_ids && parentId) {
      const registrationIds = String(metadata.registration_ids).split(",").filter(Boolean);
      if (registrationIds.length === 0) {
        return NextResponse.json({ ok: true, skipped: "empty_registration_ids" });
      }

      const now = new Date().toISOString();
      const { buildScheduledEmailDates } = await import("@/lib/email");

      for (const registrationId of registrationIds) {
        const { data: existingReg } = await admin
          .from("registrations")
          .select("id")
          .eq("id", registrationId)
          .eq("deposit_paid", true)
          .single();
        if (existingReg) continue;

        const { error: updateErr } = await admin
          .from("registrations")
          .update({ deposit_paid: true, deposit_paid_at: now, status: "confirmed", square_order_id: orderId })
          .eq("id", registrationId);

        if (updateErr) {
          console.error(`Webhook: failed to confirm registration ${registrationId}:`, updateErr.message);
          continue;
        }

        try {
          const { syncCamperFromRegistration } = await import("@/lib/sync-camper-from-registration");
          await syncCamperFromRegistration(registrationId);
        } catch (e) {
          console.error("Webhook: syncCamperFromRegistration failed:", e);
        }

        const { data: reg } = await admin
          .from("registrations")
          .select("*, session:sessions(name, start_date, end_date), submitted_by_user:users!submitted_by(name, email)")
          .eq("id", registrationId)
          .single();

        if (reg?.submitted_by_user?.email && reg?.session) {
          const scheduledDates = buildScheduledEmailDates(reg.session.start_date);
          const emailRows = [
            { template_key: "registration_confirmed", send_at: now },
            ...Object.entries(scheduledDates).map(([key, date]) => ({
              template_key: key,
              send_at: (date as Date).toISOString(),
            })),
          ].map(row => ({
            ...row,
            registration_id: registrationId,
            recipient_email: reg.submitted_by_user.email,
            status: "pending" as const,
          }));
          await admin.from("scheduled_emails").insert(emailRows);
        }
      }

      console.log(`Square webhook: confirmed ${registrationIds.length} registration(s) for order ${orderId}`);
      return NextResponse.json({ ok: true, confirmed: registrationIds.length });
    }

    // For payment types without metadata (older payment links), log and skip gracefully
    console.log(`Square webhook: unhandled type "${type}" for order ${orderId} — no action taken`);
    return NextResponse.json({ ok: true, skipped: `unhandled_type:${type ?? "none"}` });

  } catch (err: any) {
    console.error("Square webhook error:", err?.message ?? err);
    // Return 200 so Square doesn't keep retrying for non-transient errors
    return NextResponse.json({ error: "Internal error" }, { status: 200 });
  }
}
