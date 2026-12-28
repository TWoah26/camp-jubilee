import { createClient, createAdminClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function PATCH(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, ...fields } = await req.json();

  // Verify parent owns this camper profile
  const { data: link } = await supabase
    .from("parent_camper_profile_links")
    .select("id")
    .eq("parent_id", user.id)
    .eq("camper_profile_id", id)
    .single();

  if (!link) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { medications, ...profileFields } = fields;

  const admin = await createAdminClient();
  const { error } = await admin
    .from("camper_profiles")
    .update({ ...profileFields, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Replace medications
  await admin.from("medications").delete().eq("camper_profile_id", id);
  if (medications && medications.length > 0) {
    const rows = medications.map((m: any) => ({ ...m, camper_profile_id: id }));
    await admin.from("medications").insert(rows);
  }

  return NextResponse.json({ success: true });
}
