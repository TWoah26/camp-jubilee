import { createAdminClient, createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { SquareClient, SquareEnvironment } from "square";

const squareClient = new SquareClient({
  token: process.env.SQUARE_ACCESS_TOKEN,
  environment: process.env.SQUARE_ENVIRONMENT === "production" ? SquareEnvironment.Production : SquareEnvironment.Sandbox,
});

async function resolvePayment(squareClient: SquareClient, orderId: string, directPaymentId?: string | null): Promise<{ paymentId: string; amountCents: number } | null> {
  if (directPaymentId) {
    const res = await squareClient.payments.get({ paymentId: directPaymentId });
    const p = (res as any)?.payment;
    return p?.id ? { paymentId: p.id, amountCents: Number(p.amountMoney?.amount ?? 0) } : null;
  }
  const res = await squareClient.orders.get({ orderId });
  const tenders = (res as any)?.order?.tenders ?? [];
  const t = tenders[0];
  return t?.id ? { paymentId: t.id, amountCents: Number(t.amountMoney?.amount ?? 0) } : null;
}

function refundPercent(sessionStartDate: string): number {
  const start = new Date(sessionStartDate);
  const today = new Date();
  const daysUntil = Math.ceil((start.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (daysUntil > 30) return 100;
  if (daysUntil >= 14) return 50;
  return 0;
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: profile } = await supabase.from("users").select("role").eq("id", user.id).single();
  if (!["director", "administrator"].includes(profile?.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { registration_id, issue_refund } = await req.json();
  if (!registration_id) return NextResponse.json({ error: "Missing registration_id" }, { status: 400 });

  const admin = await createAdminClient();

  const { data: reg, error: fetchErr } = await admin
    .from("registrations")
    .select("id, status, deposit_paid, square_order_id, session_id, session:sessions(start_date)")
    .eq("id", registration_id)
    .single();

  if (fetchErr || !reg) return NextResponse.json({ error: "Registration not found" }, { status: 404 });

  // Fall back to tuition_payments if the registration has no square_order_id
  // (older registrations stored the payment ID there instead)
  let squareOrderId = reg.square_order_id;
  let squarePaymentId: string | null = null;
  if (!squareOrderId && reg.deposit_paid) {
    const { data: linkedCamper } = await admin
      .from("campers").select("id").eq("registration_id", registration_id).maybeSingle();
    if (linkedCamper) {
      const { data: tp } = await admin
        .from("tuition_payments")
        .select("square_payment_id")
        .eq("camper_id", linkedCamper.id)
        .not("square_payment_id", "is", null)
        .order("paid_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      squarePaymentId = tp?.square_payment_id ?? null;
      if (squarePaymentId) squareOrderId = squarePaymentId; // treat payment ID like order ID
    }
  }

  // Resolve legacy camper record early — needed for both store credit refunds and cleanup
  let legacyCamper: { id: string } | null = null;
  const { data: byRegId } = await admin
    .from("campers").select("id").eq("registration_id", registration_id).maybeSingle();
  legacyCamper = byRegId;

  if (!legacyCamper && reg.session_id) {
    const { data: fullReg } = await admin
      .from("registrations")
      .select("session_id, camper_profile:camper_profiles(first_name, last_name)")
      .eq("id", registration_id)
      .single();
    const cp = (fullReg as any)?.camper_profile;
    if (cp?.first_name && cp?.last_name && fullReg?.session_id) {
      const { data: byName } = await admin
        .from("campers")
        .select("id")
        .eq("first_name", cp.first_name)
        .eq("last_name", cp.last_name)
        .eq("session_id", fullReg.session_id)
        .maybeSingle();
      legacyCamper = byName;
    }
  }

  let refundResult: { success: boolean; message: string; depositAmount?: number; storeAmount?: number } | null = null;
  let depositRefundCents = 0;
  let storeRefundCents = 0;
  const refundErrors: string[] = [];

  if (issue_refund) {
    // --- Refund registration deposit ---
    if (reg.deposit_paid && !squareOrderId) {
      refundErrors.push("No Square order on file for deposit — refund manually from Square Dashboard");
    } else if (reg.deposit_paid && squareOrderId) {
      try {
        const resolved = await resolvePayment(squareClient, squareOrderId, squarePaymentId);
        if (!resolved) {
          refundErrors.push("Could not find deposit payment in Square");
        } else {
          const sessionStartDate = (reg.session as any)?.start_date;
          const pct = sessionStartDate ? refundPercent(sessionStartDate) : 100;
          const refundCents = Math.round(resolved.amountCents * (pct / 100));
          if (refundCents === 0) {
            refundErrors.push("No deposit refund applicable (less than 2 weeks before session)");
          } else {
            await squareClient.refunds.refundPayment({
              idempotencyKey: `refund-deposit-${registration_id}`,
              paymentId: resolved.paymentId,
              amountMoney: { amount: BigInt(refundCents), currency: "USD" },
              reason: "Registration cancelled by admin",
            });
            depositRefundCents = refundCents;
          }
        }
      } catch (err: any) {
        refundErrors.push(`Deposit refund failed: ${err?.errors?.[0]?.detail ?? err?.message}`);
      }
    }

    // --- Refund all store credit payments for this camper ---
    if (legacyCamper) {
      const { data: storeCredits } = await admin
        .from("store_transactions")
        .select("id, amount, square_order_id")
        .eq("camper_id", legacyCamper.id)
        .eq("type", "credit")
        .eq("payment_method", "square")
        .not("square_order_id", "is", null);

      for (const tx of storeCredits ?? []) {
        try {
          const resolved = await resolvePayment(squareClient, tx.square_order_id);
          if (!resolved) {
            refundErrors.push(`Store credit $${tx.amount.toFixed(2)}: payment not found in Square`);
            continue;
          }
          await squareClient.refunds.refundPayment({
            idempotencyKey: `refund-store-${tx.id}`,
            paymentId: resolved.paymentId,
            amountMoney: { amount: BigInt(resolved.amountCents), currency: "USD" },
            reason: "Store credit refunded — registration cancelled",
          });
          storeRefundCents += resolved.amountCents;
        } catch (err: any) {
          refundErrors.push(`Store credit $${tx.amount.toFixed(2)} refund failed: ${err?.errors?.[0]?.detail ?? err?.message}`);
        }
      }
    }

    const totalCents = depositRefundCents + storeRefundCents;
    const parts: string[] = [];
    if (depositRefundCents > 0) parts.push(`$${(depositRefundCents / 100).toFixed(2)} deposit`);
    if (storeRefundCents > 0) parts.push(`$${(storeRefundCents / 100).toFixed(2)} store credit`);

    if (parts.length > 0 && refundErrors.length === 0) {
      refundResult = { success: true, message: `Refunded ${parts.join(" + ")} (total $${(totalCents / 100).toFixed(2)})`, depositAmount: depositRefundCents / 100, storeAmount: storeRefundCents / 100 };
    } else if (parts.length > 0) {
      refundResult = { success: true, message: `Partial refund: ${parts.join(" + ")}. Issues: ${refundErrors.join("; ")}`, depositAmount: depositRefundCents / 100, storeAmount: storeRefundCents / 100 };
    } else {
      refundResult = { success: false, message: refundErrors.join("; ") || "No refund issued" };
    }
  }

  // Cancel the registration
  await admin.from("registrations").update({ status: "cancelled" }).eq("id", registration_id);

  if (legacyCamper) {
    await admin.from("parent_camper_links").delete().eq("camper_id", legacyCamper.id);
    await admin.from("campers").delete().eq("id", legacyCamper.id);
  }

  return NextResponse.json({ success: true, refund: refundResult });
}
