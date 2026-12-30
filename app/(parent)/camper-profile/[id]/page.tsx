import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AppShell from "@/components/AppShell";
import CamperProfilePage from "@/components/CamperProfilePage";

export default async function CamperProfileRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase.from("users").select("*").eq("id", user.id).single();
  if (!profile) redirect("/login");

  // Verify parent owns this camper profile
  const { data: link } = await supabase
    .from("parent_camper_profile_links")
    .select("id")
    .eq("parent_id", user.id)
    .eq("camper_profile_id", id)
    .single();

  if (!link) redirect("/dashboard");

  const { data: camper } = await supabase
    .from("camper_profiles")
    .select("*, medications(*), registrations(id, status, session_id, session:sessions(id, name, start_date, end_date))")
    .eq("id", id)
    .single();

  if (!camper) redirect("/dashboard");

  // Look up cabin/counselor from the synced legacy camper record for a confirmed registration
  const confirmedRegIds = (camper.registrations ?? [])
    .filter((r: any) => r.status === "confirmed")
    .map((r: any) => r.id);

  let cabinInfo: { cabin: string | null; counselorName: string | null; showCabinInfo: boolean } = {
    cabin: null, counselorName: null, showCabinInfo: false,
  };

  if (confirmedRegIds.length > 0) {
    const { data: legacyCamper } = await supabase
      .from("campers")
      .select("cabin, counselor_name, session:sessions(show_cabin_info)")
      .in("registration_id", confirmedRegIds)
      .maybeSingle();
    if (legacyCamper) {
      cabinInfo = {
        cabin: legacyCamper.cabin ?? null,
        counselorName: legacyCamper.counselor_name ?? null,
        showCabinInfo: (legacyCamper.session as any)?.show_cabin_info ?? false,
      };
    }
  }

  return (
    <AppShell role={profile.role} userName={profile.name}>
      <CamperProfilePage
        camper={camper}
        parentId={user.id}
        parentName={profile.name}
        cabin={cabinInfo.cabin}
        counselorName={cabinInfo.counselorName}
        showCabinInfo={cabinInfo.showCabinInfo}
      />
    </AppShell>
  );
}
