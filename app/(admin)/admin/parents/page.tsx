import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getAdminSessionId } from "@/lib/admin-session";
import AppShell from "@/components/AppShell";
import ParentList from "@/components/admin/ParentList";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function AdminParentsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("users").select("*").eq("id", user.id).single();
  if (!profile || !["director","administrator"].includes(profile.role)) redirect("/dashboard");

  const selectedSessionId = await getAdminSessionId();
  const { data: sessions } = await supabase.from("sessions").select("id, name").eq("archived", false).order("start_date", { ascending: true });

  // All campers (filtered by session if selected)
  let camperQuery = supabase
    .from("campers")
    .select("id, first_name, last_name, parent_email, parent_name, session_id")
    .eq("is_staff", false)
    .order("last_name");
  if (selectedSessionId) camperQuery = camperQuery.eq("session_id", selectedSessionId) as any;
  const { data: campers } = await camperQuery;

  // All approved links for those campers
  const camperIds = (campers ?? []).map((c: any) => c.id);
  const { data: links } = await supabase
    .from("parent_camper_links")
    .select("*, parent:users(id, name, email), camper:campers(id, first_name, last_name)")
    .in("camper_id", camperIds.length > 0 ? camperIds : ["none"])
    .order("linked_at", { ascending: false });

  // All parent users (for manual link dropdown)
  const { data: parents } = await supabase.from("users").select("id, name, email").eq("role", "parent").order("name");

  // Fetch last_sign_in_at for all parents from auth
  const admin = await createAdminClient();
  const { data: authUsers } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const lastSignInMap: Record<string, string | null> = {};
  for (const u of authUsers?.users ?? []) {
    lastSignInMap[u.id] = u.last_sign_in_at ?? null;
  }

  // New-system families: parents who registered via the registration flow
  const { data: newSystemLinks } = await supabase
    .from("parent_camper_profile_links")
    .select("parent_id, camper_profile:camper_profiles(first_name, last_name, registrations(status, session:sessions(name, archived)))")
    .order("created_at", { ascending: false });

  // Group by parent_id and fetch their user record
  const newParentIds = [...new Set((newSystemLinks ?? []).map((l: any) => l.parent_id))];
  const { data: newParentUsers } = newParentIds.length > 0
    ? await admin.from("users").select("id, name, email").in("id", newParentIds)
    : { data: [] };

  // Build new-system family map
  const newFamilies = (newParentUsers ?? []).map((u: any) => ({
    ...u,
    lastSignIn: lastSignInMap[u.id] ?? null,
    campers: (newSystemLinks ?? [])
      .filter((l: any) => l.parent_id === u.id)
      .map((l: any) => l.camper_profile)
      .filter(Boolean),
  }));

  return (
    <AppShell role={profile.role} userName={profile.name}>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-jubilee-green-dark">
          Families{selectedSessionId && sessions ? ` — ${sessions.find((s: any) => s.id === selectedSessionId)?.name ?? ""}` : ""}
        </h1>

        {/* New registration system families */}
        {newFamilies.length > 0 && (
          <div className="bg-white rounded-2xl shadow p-5">
            <h2 className="font-semibold text-jubilee-navy mb-4">Registered Families ({newFamilies.length})</h2>
            <div className="space-y-3">
              {newFamilies.map((f: any) => (
                <div key={f.id} className="flex items-start justify-between py-2 border-b last:border-0">
                  <div className="flex-1">
                    <p className="font-medium text-sm text-jubilee-navy">{f.name}</p>
                    <p className="text-xs text-gray-400">{f.email}</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {f.lastSignIn
                        ? `Last seen ${new Date(f.lastSignIn).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                        : "Never logged in"}
                    </p>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {f.campers.map((c: any, i: number) => {
                        const reg = (c.registrations ?? []).find((r: any) => !r.session?.archived);
                        return (
                          <span key={i} className="text-xs bg-jubilee-gold/20 text-jubilee-brown px-2 py-0.5 rounded-full">
                            {c.first_name} {c.last_name}
                            {reg?.session?.name ? ` · ${reg.session.name}` : ""}
                            {reg?.status === "confirmed" ? " ✓" : reg?.status === "pending_payment" ? " ⏳" : ""}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                  <Link href={`/admin/families/${f.id}`} className="ml-4 text-xs text-jubilee-navy hover:text-jubilee-gold font-medium whitespace-nowrap">
                    View →
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}

        <ParentList
          campers={campers ?? []}
          links={links ?? []}
          parents={parents ?? []}
          selectedSessionId={selectedSessionId ?? null}
          lastSignInMap={lastSignInMap}
        />
      </div>
    </AppShell>
  );
}
