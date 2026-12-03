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
    .select("*, medications(*), registrations(*, session:sessions(id, name, start_date, end_date))")
    .eq("id", id)
    .single();

  if (!camper) redirect("/dashboard");

  return (
    <AppShell role={profile.role} userName={profile.name}>
      <CamperProfilePage
        camper={camper}
        parentId={user.id}
        parentName={profile.name}
      />
    </AppShell>
  );
}
