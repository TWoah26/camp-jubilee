import { createAdminClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { sendEmail } from "@/lib/email";

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");
    const parentId = searchParams.get("parent_id");
    const orderId = searchParams.get("orderId") ?? searchParams.get("checkoutId");

    const supabase = await createAdminClient();

    if (type === "store_credit_multi") {
      const allocationsParam = searchParams.get("allocations") ?? "";
      const allocations = allocationsParam.split(",").map(pair => {
        const [camper_id, amountStr] = pair.split(":");
        return { camper_id, amount: parseFloat(amountStr) };
      }).filter(a => a.camper_id && a.amount > 0);

      if (!allocations.length) {
        return NextResponse.redirect(new URL("/payments?error=invalid_callback", BASE_URL));
      }

      // Idempotency check — skip if webhook already processed this order
      if (orderId) {
        const { data: existing } = await supabase
          .from("store_transactions")
          .select("id")
          .eq("square_order_id", orderId)
          .limit(1);
        if (existing && existing.length > 0) {
          return NextResponse.redirect(new URL("/payments?success=1", BASE_URL));
        }
      }

      const updateErrors: string[] = [];
      await Promise.all(allocations.map(async ({ camper_id, amount }) => {
        const { error: txError } = await supabase.from("store_transactions").insert({
          camper_id,
          amount,
          type: "credit",
          note: "Parent top-up",
          payment_method: "square",
          staff_id: parentId,
          square_order_id: orderId ?? null,
        });
        if (txError) {
          updateErrors.push(`tx:${camper_id}: ${txError.message}`);
          return;
        }
        // Atomic balance increment via Postgres function
        const { error: balError } = await supabase.rpc("add_store_balance", {
          p_camper_id: camper_id,
          p_amount: amount,
        });
        if (balError) updateErrors.push(`bal:${camper_id}: ${balError.message}`);
      }));

      if (updateErrors.length > 0) {
        console.error("Square callback store_credit_multi errors:", updateErrors);
        return NextResponse.redirect(new URL("/payments?error=callback_failed", BASE_URL));
      }

      // Send confirmation email to parent for each camper
      try {
        const { data: parent } = await supabase.from("users").select("name, email").eq("id", parentId).single();
        const { data: template } = await supabase.from("email_templates").select("subject, body").eq("key", "store_credit_added").single();
        if (parent?.email && template) {
          const camperIds = allocations.map(a => a.camper_id);
          const { data: campers } = await supabase.from("campers").select("id, first_name, store_balance").in("id", camperIds);
          for (const alloc of allocations) {
            const camper = campers?.find(c => c.id === alloc.camper_id);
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
        console.error("Store credit email failed:", e);
      }

    } else if (type === "tuition_multi") {
      const allocationsParam = searchParams.get("allocations") ?? "";
      const allocations = allocationsParam.split(",").map(part => {
        const [camper_id, amountStr, session_id] = part.split(":");
        return { camper_id, amount: parseFloat(amountStr), session_id: session_id || null };
      }).filter(a => a.camper_id && a.amount > 0);

      if (!allocations.length) {
        return NextResponse.redirect(new URL("/payments?error=invalid_callback", BASE_URL));
      }

      // Idempotency check — skip if already processed (keyed by square_payment_id + camper)
      if (orderId) {
        const camperIds = allocations.map(a => a.camper_id);
        const { data: existing } = await supabase
          .from("tuition_payments")
          .select("id")
          .eq("square_payment_id", orderId)
          .in("camper_id", camperIds)
          .limit(1);
        if (existing && existing.length > 0) {
          return NextResponse.redirect(new URL("/payments?success=1", BASE_URL));
        }
      }

      const tuitionErrors: string[] = [];
      await Promise.all(allocations.map(async ({ camper_id, amount, session_id }) => {
        const { error } = await supabase.from("tuition_payments").insert({
          camper_id,
          parent_id: parentId,
          amount,
          type: "tuition",
          payment_method: "square",
          square_payment_id: orderId ?? null,
          session_id,
        });
        if (error) tuitionErrors.push(`${camper_id}: ${error.message}`);
      }));

      if (tuitionErrors.length > 0) {
        console.error("Square callback tuition_multi errors:", tuitionErrors);
        return NextResponse.redirect(new URL("/payments?error=callback_failed", BASE_URL));
      }

    } else if (type === "store_credit") {
      const camperId = searchParams.get("camper_id");
      const amount = parseFloat(searchParams.get("amount") ?? "0");
      if (!camperId || !amount) {
        return NextResponse.redirect(new URL("/payments?error=invalid_callback", BASE_URL));
      }

      // Idempotency check
      if (orderId) {
        const { data: existing } = await supabase
          .from("store_transactions")
          .select("id")
          .eq("square_order_id", orderId)
          .limit(1);
        if (existing && existing.length > 0) {
          return NextResponse.redirect(new URL("/payments?success=1", BASE_URL));
        }
      }

      const { error: txError } = await supabase.from("store_transactions").insert({
        camper_id: camperId,
        amount,
        type: "credit",
        note: "Parent top-up",
        payment_method: "square",
        staff_id: parentId,
        square_order_id: orderId ?? null,
      });
      if (txError) {
        console.error("Square callback store_credit tx error:", txError.message);
        return NextResponse.redirect(new URL("/payments?error=callback_failed", BASE_URL));
      }
      const { error: balError } = await supabase.rpc("add_store_balance", {
        p_camper_id: camperId,
        p_amount: amount,
      });
      if (balError) {
        console.error("Square callback store_credit balance error:", balError.message);
        return NextResponse.redirect(new URL("/payments?error=callback_failed", BASE_URL));
      }

    } else if (type === "registration_deposit_multi") {
      const registrationIdsParam = searchParams.get("registration_ids") ?? "";
      const registrationIds = registrationIdsParam.split(",").filter(Boolean);
      if (!registrationIds.length) {
        return NextResponse.redirect(new URL("/dashboard?error=invalid_callback", BASE_URL));
      }

      // Parse per-registration amounts paid today (dollars)
      const regAmountsParam = searchParams.get("reg_amounts") ?? "";
      const regAmounts: Record<string, number> = Object.fromEntries(
        regAmountsParam.split(",").filter(Boolean).map(pair => {
          const [id, amtStr] = pair.split(":");
          return [id, parseFloat(amtStr) || 50];
        })
      );

      const now = new Date().toISOString();
      const { buildScheduledEmailDates } = await import("@/lib/email");

      for (const registrationId of registrationIds) {
        const { data: existingReg } = await supabase
          .from("registrations")
          .select("id")
          .eq("id", registrationId)
          .eq("deposit_paid", true)
          .single();
        if (existingReg) continue;

        const { error: updateErr } = await supabase
          .from("registrations")
          .update({ deposit_paid: true, deposit_paid_at: now, status: "confirmed", square_order_id: orderId })
          .eq("id", registrationId);

        if (updateErr) {
          console.error(`Callback: failed to confirm registration ${registrationId}:`, updateErr.message);
          return NextResponse.redirect(new URL("/dashboard?error=callback_failed", BASE_URL));
        }

        const { data: reg } = await supabase
          .from("registrations")
          .select("*, camper_profile:camper_profiles(id, first_name, last_name), session:sessions(name, start_date, end_date), submitted_by_user:users!submitted_by(name, email)")
          .eq("id", registrationId)
          .single();

        // Sync to legacy campers table
        try {
          const { syncCamperFromRegistration } = await import("@/lib/sync-camper-from-registration");
          await syncCamperFromRegistration(registrationId);
        } catch (e) {
          console.error("syncCamperFromRegistration failed:", e);
        }

        // Record deposit in tuition_payments so it shows in Finances and balance calcs
        if (parentId) {
          const { data: syncedCamper } = await supabase
            .from("campers")
            .select("id")
            .eq("registration_id", registrationId)
            .maybeSingle();
          if (syncedCamper?.id) {
            const amountPaid = regAmounts[registrationId] ?? 50;
            const { error: tpErr } = await supabase.from("tuition_payments").insert({
              camper_id: syncedCamper.id,
              parent_id: parentId,
              amount: amountPaid,
              type: amountPaid <= 50 ? "deposit" : "tuition",
              payment_method: "square",
              square_payment_id: orderId ?? null,
              session_id: reg?.session_id ?? null,
            });
            if (tpErr) console.error("Deposit tuition_payment insert:", tpErr.message);
          }
        }

        if (reg?.submitted_by_user?.email && reg?.session) {
          // Send confirmation email immediately
          try {
            const { data: template } = await supabase.from("email_templates").select("subject, body").eq("key", "registration_confirmed").single();
            if (template) {
              const startDate = new Date(reg.session.start_date).toLocaleDateString("en-US", { month: "long", day: "numeric" });
              const endDate = new Date(reg.session.end_date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
              await sendEmail({
                to: reg.submitted_by_user.email,
                subject: template.subject,
                body: template.body,
                vars: {
                  parent_name: reg.submitted_by_user.name ?? "there",
                  camper_name: reg.camper_profile ? `${reg.camper_profile.first_name} ${reg.camper_profile.last_name}`.trim() : "your camper",
                  session_name: reg.session.name,
                  session_dates: `${startDate} – ${endDate}`,
                  tuition_commitment: reg.tuition_commitment ?? "",
                },
              });
            }
          } catch (e) {
            console.error("Confirmation email failed:", e);
          }

          // Schedule reminder emails
          const scheduledDates = buildScheduledEmailDates(reg.session.start_date);
          const emailRows = Object.entries(scheduledDates).map(([key, date]) => ({
            template_key: key,
            send_at: (date as Date).toISOString(),
            registration_id: registrationId,
            recipient_email: reg.submitted_by_user.email,
            status: "pending" as const,
          }));
          if (emailRows.length) await supabase.from("scheduled_emails").insert(emailRows);
        }
      }

      return NextResponse.redirect(new URL("/dashboard?registered=1", BASE_URL));

    } else if (type === "registration_deposit") {
      const registrationId = searchParams.get("registration_id");
      if (!registrationId) {
        return NextResponse.redirect(new URL("/dashboard?error=invalid_callback", BASE_URL));
      }

      // Idempotency check
      const { data: existingReg } = await supabase
        .from("registrations")
        .select("id")
        .eq("id", registrationId)
        .eq("deposit_paid", true)
        .single();
      if (existingReg) {
        return NextResponse.redirect(new URL("/dashboard?registered=1", BASE_URL));
      }

      const now = new Date().toISOString();
      const { error: updateError } = await supabase
        .from("registrations")
        .update({
          deposit_paid: true,
          deposit_paid_at: now,
          status: "confirmed",
          square_order_id: orderId,
        })
        .eq("id", registrationId);

      if (updateError) {
        console.error("Registration deposit update error:", updateError.message);
        return NextResponse.redirect(new URL("/dashboard?error=callback_failed", BASE_URL));
      }

      // Fetch registration data for email scheduling
      const { data: reg } = await supabase
        .from("registrations")
        .select("*, session:sessions(name, start_date, end_date), submitted_by_user:users!submitted_by(name, email)")
        .eq("id", registrationId)
        .single();

      // Sync to legacy campers table
      try {
        const { syncCamperFromRegistration } = await import("@/lib/sync-camper-from-registration");
        await syncCamperFromRegistration(registrationId);
      } catch (e) {
        console.error("syncCamperFromRegistration failed:", e);
      }

      if (reg?.submitted_by_user?.email && reg?.session) {
        const { buildScheduledEmailDates } = await import("@/lib/email");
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

        await supabase.from("scheduled_emails").insert(emailRows);
      }

      return NextResponse.redirect(new URL("/dashboard?registered=1", BASE_URL));

    } else {
      // Tuition / registration fee payment (single)
      const camperId = searchParams.get("camper_id");
      const amount = parseFloat(searchParams.get("amount") ?? "0");
      const sessionId = searchParams.get("session_id") ?? null;
      if (!camperId || !parentId || !type || !amount) {
        return NextResponse.redirect(new URL("/payments?error=invalid_callback", BASE_URL));
      }
      const { error } = await supabase.from("tuition_payments").insert({
        camper_id: camperId,
        parent_id: parentId,
        amount,
        type,
        payment_method: "square",
        square_payment_id: orderId,
        session_id: sessionId,
      });
      if (error) {
        console.error("Square callback tuition error:", error.message);
        return NextResponse.redirect(new URL("/payments?error=callback_failed", BASE_URL));
      }
    }

    return NextResponse.redirect(new URL("/payments?success=1", BASE_URL));
  } catch (err) {
    console.error("Square callback error:", err);
    return NextResponse.redirect(new URL("/payments?error=callback_failed", BASE_URL));
  }
}
