import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import Link from "next/link";

export default async function FamilyPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase.from("users").select("*").eq("id", user.id).single();
  if (!profile) redirect("/login");

  const { data: links } = await supabase
    .from("parent_camper_profile_links")
    .select("*, camper_profile:camper_profiles(*, medications(*))")
    .eq("parent_id", user.id);

  const camperIds = (links ?? []).map((l: any) => l.camper_profile_id);

  const { data: registrations } = await supabase
    .from("registrations")
    .select("*, session:sessions(name, start_date, end_date)")
    .in("camper_profile_id", camperIds.length > 0 ? camperIds : ["none"])
    .neq("status", "cancelled");

  const regsByCamper: Record<string, any[]> = {};
  for (const reg of registrations ?? []) {
    if (!regsByCamper[reg.camper_profile_id]) regsByCamper[reg.camper_profile_id] = [];
    regsByCamper[reg.camper_profile_id].push(reg);
  }

  const statusChip = (status: string) => {
    const map: Record<string, string> = {
      confirmed: "bg-green-100 text-green-700",
      pending_payment: "bg-amber-100 text-amber-700",
      waitlisted: "bg-gray-100 text-gray-600",
    };
    const labels: Record<string, string> = {
      confirmed: "Confirmed",
      pending_payment: "Pending Payment",
      waitlisted: "Waitlisted",
    };
    return { cls: map[status] ?? "bg-gray-100 text-gray-600", label: labels[status] ?? status };
  };

  return (
    <AppShell role={profile.role} userName={profile.name}>
      <div className="max-w-2xl mx-auto px-4 py-6">
        <h1 className="text-2xl font-bold text-jubilee-navy mb-6">My Family</h1>

        {(links ?? []).length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            <p className="text-lg mb-4">No campers yet</p>
            <Link href="/register" className="inline-block bg-jubilee-navy text-white px-6 py-2.5 rounded-lg font-medium hover:bg-jubilee-gold transition-colors">
              Register for Camp
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {(links ?? []).map((link: any) => {
              const camper = link.camper_profile;
              const camperRegs = regsByCamper[camper.id] ?? [];
              return (
                <div key={link.id} className="bg-white rounded-2xl shadow p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="font-semibold text-jubilee-navy text-lg">
                      {camper.first_name} {camper.last_name}
                    </h2>
                    <span className="text-xs px-2 py-1 bg-jubilee-navy/10 text-jubilee-navy rounded-full capitalize">{camper.gender}</span>
                  </div>

                  {camper.date_of_birth && (
                    <p className="text-sm text-gray-500 mb-3">Born: {camper.date_of_birth}</p>
                  )}

                  {camperRegs.length > 0 && (
                    <div className="mb-3">
                      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Registrations</p>
                      <div className="space-y-1">
                        {camperRegs.map((reg: any) => {
                          const chip = statusChip(reg.status);
                          return (
                            <div key={reg.id} className="flex items-center justify-between text-sm">
                              <span className="text-gray-700">{reg.session?.name}</span>
                              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${chip.cls}`}>{chip.label}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {camper.has_allergies && <span className="text-xs px-2 py-0.5 bg-amber-100 text-amber-700 rounded-full">Allergies</span>}
                    {camper.has_medications && <span className="text-xs px-2 py-0.5 bg-amber-100 text-amber-700 rounded-full">Medications</span>}
                    {camper.has_food_needs && <span className="text-xs px-2 py-0.5 bg-amber-100 text-amber-700 rounded-full">Food Needs</span>}
                  </div>

                  <Link href={`/family/${camper.id}/edit`} className="text-sm text-jubilee-navy hover:underline">
                    Edit Profile →
                  </Link>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-6 text-center">
          <Link href="/register" className="text-jubilee-navy font-medium hover:underline">
            + Register Another Camper
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
