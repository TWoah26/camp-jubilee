import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AppShell from "@/components/AppShell";
import SessionForm from "@/components/admin/SessionForm";

export default async function AdminSessionPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("users").select("*").eq("id", user.id).single();
  if (!profile || !["director","administrator"].includes(profile.role)) redirect("/dashboard");

  const { data: rawSessions } = await supabase
    .from("sessions")
    .select("*")
    .order("start_date", { ascending: true });

  const today = new Date().toISOString().slice(0, 10);
  const active = (rawSessions ?? []).filter(s => !s.archived);
  const archived = (rawSessions ?? []).filter(s => s.archived);
  const upcoming = active.filter(s => !s.session_closed && s.end_date >= today);
  const past = active.filter(s => s.session_closed || s.end_date < today);
  const sessions = [...upcoming, ...past];

  // Per-session enrollment and revenue from tuition_payments
  const [{ data: payments }, { data: camperGenders }] = await Promise.all([
    supabase.from("tuition_payments").select("session_id, camper_id, amount"),
    supabase.from("campers").select("id, session_id, gender").eq("is_staff", false),
  ]);

  // Build stats map: session_id -> { revenue, camperCount, boys, girls }
  const statsMap: Record<string, { revenue: number; camperIds: Set<string> }> = {};
  for (const p of payments ?? []) {
    const key = p.session_id;
    if (!key) continue;
    if (!statsMap[key]) statsMap[key] = { revenue: 0, camperIds: new Set() };
    statsMap[key].revenue += p.amount;
    statsMap[key].camperIds.add(p.camper_id);
  }

  // Gender counts per session from campers table
  const genderMap: Record<string, { boys: number; girls: number }> = {};
  for (const c of camperGenders ?? []) {
    if (!c.session_id) continue;
    if (!genderMap[c.session_id]) genderMap[c.session_id] = { boys: 0, girls: 0 };
    if (c.gender === "male") genderMap[c.session_id].boys++;
    else if (c.gender === "female") genderMap[c.session_id].girls++;
  }

  // Serialize for client (Sets aren't JSON-serializable)
  const sessionStats: Record<string, { revenue: number; camperCount: number; boys: number; girls: number }> = {};
  for (const [key, val] of Object.entries(statsMap)) {
    sessionStats[key] = {
      revenue: val.revenue,
      camperCount: val.camperIds.size,
      boys: genderMap[key]?.boys ?? 0,
      girls: genderMap[key]?.girls ?? 0,
    };
  }

  return (
    <AppShell role={profile.role} userName={profile.name}>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-jubilee-green-dark">Session Management</h1>
        <SessionForm sessions={sessions ?? []} archivedSessions={archived ?? []} sessionStats={sessionStats} />
      </div>
    </AppShell>
  );
}
