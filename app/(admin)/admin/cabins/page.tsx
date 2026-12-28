import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getAdminSessionId } from "@/lib/admin-session";
import AppShell from "@/components/AppShell";
import CabinPlanner from "@/components/admin/CabinPlanner";

export const dynamic = "force-dynamic";

export default async function AdminCabinsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("users").select("*").eq("id", user.id).single();
  if (!profile || !["director", "administrator"].includes(profile.role)) redirect("/dashboard");

  const selectedSessionId = await getAdminSessionId();
  const admin = await createAdminClient();

  if (!selectedSessionId) {
    return (
      <AppShell role={profile.role} userName={profile.name}>
        <div className="flex items-center justify-center h-64">
          <p className="text-gray-400 text-lg">Select a session to manage cabin assignments.</p>
        </div>
      </AppShell>
    );
  }

  const [{ data: cabins }, { data: campers }, { data: sessions }] = await Promise.all([
    admin.from("cabins").select("*").eq("session_id", selectedSessionId).order("created_at"),
    admin
      .from("campers")
      .select("id, first_name, last_name, cabin, counselor_name")
      .eq("session_id", selectedSessionId)
      .eq("is_staff", false)
      .order("last_name"),
    supabase.from("sessions").select("id, name").eq("archived", false).order("start_date", { ascending: true }),
  ]);

  const sessionName = sessions?.find((s: { id: string; name: string }) => s.id === selectedSessionId)?.name ?? "";

  return (
    <AppShell role={profile.role} userName={profile.name}>
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-jubilee-green-dark">
          Cabin Assignments — {sessionName}
        </h1>
        <CabinPlanner
          sessionId={selectedSessionId}
          initialCabins={cabins ?? []}
          initialCampers={campers ?? []}
        />
      </div>
    </AppShell>
  );
}
