import { createAdminClient, createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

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

  const { data: reg, error: fetchError } = await admin
    .from("registrations")
    .select("*, session:sessions(name, start_date, end_date), camper_profile:camper_profiles(first_name, last_name), submitted_by_user:users!submitted_by(name, email)")
    .eq("id", registration_id)
    .single();

  if (fetchError || !reg) return NextResponse.json({ error: "Registration not found" }, { status: 404 });
  if (reg.status !== "waitlisted") return NextResponse.json({ error: "Registration is not on the waitlist" }, { status: 400 });

  const { error: updateError } = await admin
    .from("registrations")
    .update({ status: "pending_payment" })
    .eq("id", registration_id);

  if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });

  // Send waitlist promotion email
  try {
    const { data: template } = await admin
      .from("email_templates")
      .select("subject, body")
      .eq("key", "registration_waitlist_promoted")
      .single();

    if (reg.submitted_by_user?.email && template) {
      const { sendEmail } = await import("@/lib/email");
      const startDate = new Date(reg.session.start_date).toLocaleDateString("en-US", { month: "long", day: "numeric" });
      const endDate = new Date(reg.session.end_date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
      await sendEmail({
        to: reg.submitted_by_user.email,
        subject: template.subject,
        body: template.body,
        vars: {
          parent_name: reg.submitted_by_user.name ?? "there",
          camper_name: `${reg.camper_profile.first_name} ${reg.camper_profile.last_name}`.trim(),
          session_name: reg.session.name,
          session_dates: `${startDate} – ${endDate}`,
        },
      });
    }
  } catch (e) {
    console.error("Waitlist promotion email failed:", e);
  }

  return NextResponse.json({ success: true });
}
