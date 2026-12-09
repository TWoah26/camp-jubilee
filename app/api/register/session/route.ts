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
    .select("id, boys_capacity, girls_capacity, session_closed")
    .eq("id", session_id)
    .single();

  if (sessionError || !session) return NextResponse.json({ error: "Session not found" }, { status: 404 });
  if (session.session_closed) return NextResponse.json({ error: "Session is closed" }, { status: 400 });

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
    .select("gender")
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
  if (gender === "male" && session.boys_capacity !== null && boysEnrolled >= session.boys_capacity) {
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

  return NextResponse.json({ success: true, registration, waitlisted: status === "waitlisted" });
}
