import { NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

async function authorizeDirector() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("users").select("role").eq("id", user.id).single();
  if (!profile || !["director", "administrator"].includes(profile.role)) return null;
  return user;
}

export async function POST(req: Request) {
  const user = await authorizeDirector();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { camper_id, cabin_id } = await req.json();
  if (!camper_id) return NextResponse.json({ error: "camper_id required" }, { status: 400 });

  const admin = await createAdminClient();

  if (!cabin_id) {
    // Unassign
    const { error } = await admin
      .from("campers")
      .update({ cabin: null, counselor_name: null })
      .eq("id", camper_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  }

  // Look up the cabin
  const { data: cabin, error: cabinErr } = await admin
    .from("cabins")
    .select("name, counselor_name")
    .eq("id", cabin_id)
    .single();

  if (cabinErr || !cabin) return NextResponse.json({ error: "Cabin not found" }, { status: 404 });

  const { error } = await admin
    .from("campers")
    .update({ cabin: cabin.name, counselor_name: cabin.counselor_name })
    .eq("id", camper_id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true, cabin: cabin.name });
}
