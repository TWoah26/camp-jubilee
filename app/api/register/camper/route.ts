import { createClient, createAdminClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = await createAdminClient();
  const { data: links, error } = await admin
    .from("parent_camper_profile_links")
    .select("*, camper_profile:camper_profiles(*, medications(*))")
    .eq("parent_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ camper_profiles: (links ?? []).map((l: any) => l.camper_profile) });
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { first_name, last_name, date_of_birth, gender, phone, email,
          has_allergies, allergy_details, has_medications, has_food_needs,
          food_needs_details, medications } = body;

  const admin = await createAdminClient();
  const { data: profile, error: profileError } = await admin
    .from("camper_profiles")
    .insert({ first_name, last_name, date_of_birth, gender, phone, email,
               has_allergies: !!has_allergies, allergy_details,
               has_medications: !!has_medications, has_food_needs: !!has_food_needs,
               food_needs_details })
    .select()
    .single();

  if (profileError) return NextResponse.json({ error: profileError.message }, { status: 500 });

  const { error: linkError } = await admin
    .from("parent_camper_profile_links")
    .insert({ parent_id: user.id, camper_profile_id: profile.id });

  if (linkError) return NextResponse.json({ error: linkError.message }, { status: 500 });

  if (medications && medications.length > 0) {
    const rows = medications.map((m: any) => ({ ...m, camper_profile_id: profile.id }));
    await admin.from("medications").insert(rows);
  }

  return NextResponse.json({ success: true, camper_profile: profile });
}

export async function PUT(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { id, medications, ...fields } = body;

  const admin = await createAdminClient();
  const { data: link } = await admin
    .from("parent_camper_profile_links")
    .select("id")
    .eq("parent_id", user.id)
    .eq("camper_profile_id", id)
    .single();

  if (!link) return NextResponse.json({ error: "Not authorized for this camper" }, { status: 403 });

  const { error: updateError } = await admin
    .from("camper_profiles")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });

  await admin.from("medications").delete().eq("camper_profile_id", id);
  if (medications && medications.length > 0) {
    const rows = medications.map((m: any) => ({ ...m, camper_profile_id: id }));
    await admin.from("medications").insert(rows);
  }

  return NextResponse.json({ success: true });
}
