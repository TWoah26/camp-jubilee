import { createAdminClient } from "@/lib/supabase/server";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

// Promo codes: code -> discount percentage (100 = free)
const PROMO_CODES: Record<string, number> = {
  STAFF2026: 100,
};

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { code, registration_id, registration_ids } = await req.json();

  // Support both single (from camper profile page) and multi (from cart)
  const ids: string[] = registration_ids ?? (registration_id ? [registration_id] : []);
  if (!ids.length) return NextResponse.json({ error: "No registrations provided" }, { status: 400 });

  const discount = PROMO_CODES[String(code).toUpperCase()];
  if (discount === undefined) {
    return NextResponse.json({ error: "Invalid promo code" }, { status: 400 });
  }

  if (discount < 100) {
    return NextResponse.json({ error: "Partial discounts not yet supported" }, { status: 400 });
  }

  const admin = await createAdminClient();
  const now = new Date().toISOString();

  for (const id of ids) {
    const { data: existing } = await admin
      .from("registrations")
      .select("id, deposit_paid")
      .eq("id", id)
      .single();

    if (!existing) continue;
    if (existing.deposit_paid) continue;

    const { error: updateError } = await admin
      .from("registrations")
      .update({ deposit_paid: true, deposit_paid_at: now, status: "confirmed" })
      .eq("id", id);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    const { data: reg } = await admin
      .from("registrations")
      .select("*, session:sessions(name, start_date, end_date, tuition_amount), submitted_by_user:users!submitted_by(name, email)")
      .eq("id", id)
      .single();

    // Sync camper to legacy system so in-camp tools see them
    try {
      const { syncCamperFromRegistration } = await import("@/lib/sync-camper-from-registration");
      await syncCamperFromRegistration(id);
    } catch (e) {
      console.error("syncCamperFromRegistration failed:", e);
    }

    // Insert a tuition_payments record so check-in shows $0 balance due
    if (discount === 100 && reg?.session_id) {
      const tuitionAmount = (reg.session as any)?.tuition_amount ?? 0;
      const { data: legacyCamper } = await admin
        .from("campers")
        .select("id")
        .eq("registration_id", id)
        .single();

      if (legacyCamper && tuitionAmount > 0) {
        await admin.from("tuition_payments").insert({
          camper_id: legacyCamper.id,
          parent_id: user.id,
          amount: tuitionAmount,
          type: "balance",
          payment_method: "promo",
          session_id: reg.session_id,
        });
      }
    }

    if (reg?.submitted_by_user?.email && reg?.session) {
      try {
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
          registration_id: id,
          recipient_email: reg.submitted_by_user.email,
          status: "pending" as const,
        }));
        await admin.from("scheduled_emails").insert(emailRows);
      } catch {
        // Email scheduling failure shouldn't block confirmation
      }
    }
  }

  return NextResponse.json({ ok: true });
}
