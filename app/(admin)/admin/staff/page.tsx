import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAdminSessionId } from "@/lib/admin-session";
import AppShell from "@/components/AppShell";
import StaffRoster from "@/components/admin/StaffRoster";

export const dynamic = "force-dynamic";

export default async function AdminStaffPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("users").select("*").eq("id", user.id).single();
  if (!profile || !["director", "administrator"].includes(profile.role)) redirect("/dashboard");

  const selectedSessionId = await getAdminSessionId();

  // All sessions (non-archived) for the selector
  const { data: sessions } = await supabase
    .from("sessions")
    .select("id, name, start_date, end_date")
    .eq("archived", false)
    .order("start_date", { ascending: false });

  // Resolve which session to show
  let activeSession: any = null;
  if (selectedSessionId) {
    activeSession = (sessions ?? []).find((s: any) => s.id === selectedSessionId) ?? null;
  }
  if (!activeSession) {
    const { data: s } = await supabase.from("sessions").select("*").eq("is_active", true).order("created_at", { ascending: false }).limit(1).single();
    activeSession = s ?? null;
  }

  // All staff users
  const { data: staffUsers } = await supabase
    .from("users")
    .select("id, name, email, role")
    .in("role", ["staff", "nurse", "media", "store", "administrator"])
    .order("name");

  // Staff checked in for the active session
  const { data: enrolled } = activeSession
    ? await supabase.from("staff_sessions").select("user_id").eq("session_id", activeSession.id)
    : { data: [] };

  const enrolledIds = new Set((enrolled ?? []).map((r: any) => r.user_id));

  return (
    <AppShell role={profile.role} userName={profile.name}>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-jubilee-navy">Staff Roster</h1>
        <StaffRoster
          staffUsers={staffUsers ?? []}
          enrolledIds={Array.from(enrolledIds)}
          activeSession={activeSession}
          sessions={sessions ?? []}
        />
      </div>
    </AppShell>
  );
}
