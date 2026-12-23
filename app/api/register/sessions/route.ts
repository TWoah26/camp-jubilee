import { createAdminClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function GET() {
  const admin = await createAdminClient();

  const { data: sessions, error: sessionsError } = await admin
    .from("sessions")
    .select("id, name, start_date, end_date, boys_capacity, girls_capacity, grade_min, grade_max, is_active, waitlist_only")
    .eq("session_closed", false)
    .eq("is_active", true)
    .order("start_date", { ascending: true });

  if (sessionsError) return NextResponse.json({ error: sessionsError.message }, { status: 500 });

  const sessionIds = (sessions ?? []).map((s: any) => s.id);
  const { data: enrollments } = await admin
    .from("registrations")
    .select("session_id, camper_profile:camper_profiles(gender)")
    .in("status", ["confirmed", "pending_payment"])
    .in("session_id", sessionIds.length > 0 ? sessionIds : ["none"]);

  const sessionsWithCounts = (sessions ?? []).map((session: any) => {
    const sessionEnrollments = (enrollments ?? []).filter((e: any) => e.session_id === session.id);
    const boys_enrolled = sessionEnrollments.filter((e: any) => e.camper_profile?.gender === "male").length;
    const girls_enrolled = sessionEnrollments.filter((e: any) => e.camper_profile?.gender === "female").length;
    return { ...session, boys_enrolled, girls_enrolled };
  });

  return NextResponse.json({ sessions: sessionsWithCounts });
}
