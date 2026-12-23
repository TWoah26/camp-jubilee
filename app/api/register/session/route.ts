import { createClient, createAdminClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { camper_profile_id, session_id, grade_completed, tshirt_size,
          cabin_mate_request, tuition_commitment, tuition_commitment_amount } = body;

  const admin = await createAdminClient();

  const { data: session, error: sessionError } = await admin
    .from("sessions")
    .select("id, name, start_date, end_date, boys_capacity, girls_capacity, session_closed, is_active, waitlist_only")
    .eq("id", session_id)
    .single();

  if (sessionError || !session) return NextResponse.json({ error: "Session not found" }, { status: 404 });
  if (session.session_closed) return NextResponse.json({ error: "Session is closed" }, { status: 400 });
  if (!session.is_active) return NextResponse.json({ error: "Session is not open for registration" }, { status: 400 });

  // Block re-registration if already confirmed or paid
  const { data: existingReg } = await admin
    .from("registrations")
    .select("id, status")
    .eq("camper_profile_id", camper_profile_id)
    .eq("session_id", session_id)
    .in("status", ["confirmed", "pending_payment", "waitlisted"])
    .maybeSingle();

  if (existingReg) {
    const msg = existingReg.status === "confirmed"
      ? "This camper is already registered for this session."
      : existingReg.status === "waitlisted"
      ? "This camper is already on the waitlist for this session."
      : "This camper already has a pending registration for this session.";
    return NextResponse.json({ error: msg, existing: true }, { status: 409 });
  }

  const { data: camper } = await admin
    .from("camper_profiles")
    .select("gender, first_name, last_name")
    .eq("id", camper_profile_id)
    .single();

  const gender = camper?.gender;

  const { data: enrollments } = await admin
    .from("registrations")
    .select("id, camper_profile:camper_profiles(gender)")
    .eq("session_id", session_id)
    .in("status", ["confirmed", "pending_payment", "waitlisted"]);

  const boysEnrolled = (enrollments ?? []).filter((e: any) => e.camper_profile?.gender === "male").length;
  const girlsEnrolled = (enrollments ?? []).filter((e: any) => e.camper_profile?.gender === "female").length;

  let status = "pending_payment";
  if (session.waitlist_only) {
    status = "waitlisted";
  } else if (gender === "male" && session.boys_capacity !== null && boysEnrolled >= session.boys_capacity) {
    status = "waitlisted";
  } else if (gender === "female" && session.girls_capacity !== null && girlsEnrolled >= session.girls_capacity) {
    status = "waitlisted";
  }

  const { data: registration, error: regError } = await admin
    .from("registrations")
    .insert({
      camper_profile_id,
      session_id,
      submitted_by: user.id,
      status,
      grade_completed,
      tshirt_size,
      cabin_mate_request,
      tuition_commitment,
      tuition_commitment_amount,
    })
    .select()
    .single();

  if (regError) return NextResponse.json({ error: regError.message }, { status: 500 });

  // Create legacy camper record immediately so parent can add funds and
  // in-camp tools see the camper right away (sync updates again on payment confirmation)
  try {
    const { syncCamperFromRegistration } = await import("@/lib/sync-camper-from-registration");
    await syncCamperFromRegistration(registration.id);
  } catch (e) {
    console.error("syncCamperFromRegistration at registration failed:", e);
  }

  // Send waitlist confirmation email if waitlisted
  if (status === "waitlisted") {
    try {
      const { data: parent } = await admin.from("users").select("name, email").eq("id", user.id).single();
      const { data: template } = await admin.from("email_templates").select("subject, body").eq("key", "registration_waitlisted").single();
      if (parent?.email && template) {
        const { sendEmail } = await import("@/lib/email");
        const startDate = new Date(session.start_date).toLocaleDateString("en-US", { month: "long", day: "numeric" });
        const endDate = new Date(session.end_date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
        await sendEmail({
          to: parent.email,
          subject: template.subject,
          body: template.body,
          vars: {
            parent_name: parent.name ?? "there",
            camper_name: camper ? `${camper.first_name} ${camper.last_name}`.trim() : "your camper",
            session_name: session.name,
            session_dates: `${startDate} – ${endDate}`,
          },
        });
      }
    } catch (e) {
      console.error("Waitlist email failed:", e);
    }
  }

  return NextResponse.json({ success: true, registration, waitlisted: status === "waitlisted" });
}
