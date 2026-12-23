import { createAdminClient, createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { buildScheduledEmailDates } from "@/lib/email";

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: profile } = await supabase.from("users").select("role").eq("id", user.id).single();
  if (!profile || !["director", "administrator"].includes(profile.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { registration_id } = await req.json();
  if (!registration_id) return NextResponse.json({ error: "Missing registration_id" }, { status: 400 });

  const admin = await createAdminClient();
  const now = new Date().toISOString();

  const { error } = await admin
    .from("registrations")
    .update({ deposit_paid: true, deposit_paid_at: now, status: "confirmed" })
    .eq("id", registration_id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  try {
    const { syncCamperFromRegistration } = await import("@/lib/sync-camper-from-registration");
    await syncCamperFromRegistration(registration_id);
  } catch (e) {
    console.error("syncCamperFromRegistration failed:", e);
  }

  // Schedule confirmation and reminder emails (same as Square callback flow)
  try {
    const { data: reg } = await admin
      .from("registrations")
      .select("*, session:sessions(name, start_date, end_date), submitted_by_user:users!submitted_by(name, email)")
      .eq("id", registration_id)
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
        registration_id,
        recipient_email: reg.submitted_by_user.email,
        status: "pending" as const,
      }));
      await admin.from("scheduled_emails").insert(emailRows);
    }
  } catch (e) {
    console.error("Email scheduling after admin confirm failed:", e);
  }

  return NextResponse.json({ success: true });
}
