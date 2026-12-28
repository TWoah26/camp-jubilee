import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import AppShell from "@/components/AppShell";
import MedicalRoster from "@/components/admin/MedicalRoster";

export const dynamic = "force-dynamic";

export default async function AdminMedicalPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase.from("users").select("*").eq("id", user.id).single();
  if (!profile || !["director","administrator","nurse"].includes(profile.role)) redirect("/dashboard");

  // Use admin client for all data reads — the nurse role is not in the campers RLS policy,
  // so a regular client returns empty results for any non-director user.
  const admin = await createAdminClient();

  const { data: activeSessions } = await admin.from("sessions").select("id").eq("archived", false);
  const activeSessionIds = (activeSessions ?? []).map((s: any) => s.id);

  const [{ data: campers }, { data: sessions }, { data: parentLinks }] = await Promise.all([
    admin
      .from("campers")
      .select(`
        id, first_name, last_name, cabin, is_staff, session_id,
        session:sessions(name),
        medical_info(
          food_allergies, medication_allergies, environmental_allergies,
          conditions, doctor_name, doctor_phone,
          insurance_provider, insurance_policy_number,
          emergency_contact_1_name, emergency_contact_1_relationship, emergency_contact_1_phone,
          emergency_contact_2_name, emergency_contact_2_relationship, emergency_contact_2_phone,
          additional_notes, updated_at
        ),
        registration:registrations!registration_id(
          camper_profile:camper_profiles!camper_profile_id(
            has_allergies, allergy_details,
            has_food_needs, food_needs_details,
            medications(id, name, dosage, frequency, notes)
          )
        )
      `)
      .in("session_id", activeSessionIds.length > 0 ? activeSessionIds : ["none"])
      .order("last_name"),
    admin
      .from("sessions")
      .select("id, name")
      .eq("archived", false)
      .order("start_date", { ascending: true }),
    admin
      .from("parent_camper_links")
      .select("camper_id, parent:users(id, name, email)")
      .eq("approved", true),
  ]);

  // Build a map of camper_id → linked parents
  const parentsByCamper: Record<string, { id: string; name: string; email: string }[]> = {};
  for (const link of parentLinks ?? []) {
    if (!parentsByCamper[link.camper_id]) parentsByCamper[link.camper_id] = [];
    if (link.parent) parentsByCamper[link.camper_id].push(link.parent as any);
  }

  // Normalize: Supabase returns medical_info as array when joined (take first element)
  const normalized = (campers ?? []).map((c: any) => {
    const cp = c.registration?.camper_profile ?? null;
    return {
      ...c,
      medical_info: Array.isArray(c.medical_info) ? c.medical_info[0] ?? null : c.medical_info,
      medications: (cp?.medications ?? []).map((m: any) => ({
        id: m.id,
        name: m.name,
        dose: m.dosage ?? "",
        frequency: m.frequency ?? "",
        instructions: m.notes ?? "",
        time_of_day: [],
      })),
      profile_allergies: cp?.has_allergies ? (cp.allergy_details || "Yes (no details provided)") : null,
      profile_food_needs: cp?.has_food_needs ? (cp.food_needs_details || "Yes (no details provided)") : null,
      parents: parentsByCamper[c.id] ?? [],
    };
  });

  return (
    <AppShell role={profile.role} userName={profile.name}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-jubilee-green-dark">Medical Information</h1>
          <p className="text-gray-500 text-sm mt-1">Confidential — for director and nursing staff only.</p>
        </div>
        <MedicalRoster campers={normalized} sessions={sessions ?? []} />
      </div>
    </AppShell>
  );
}
