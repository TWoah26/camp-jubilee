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

export async function GET(req: Request) {
  const user = await authorizeDirector();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const session_id = searchParams.get("session_id");
  if (!session_id) return NextResponse.json({ error: "session_id required" }, { status: 400 });

  const admin = await createAdminClient();
  const { data, error } = await admin
    .from("cabins")
    .select("*")
    .eq("session_id", session_id)
    .order("created_at");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(req: Request) {
  const user = await authorizeDirector();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { session_id, name, counselor_name } = await req.json();
  if (!session_id || !name) return NextResponse.json({ error: "session_id and name required" }, { status: 400 });

  const admin = await createAdminClient();
  const { data, error } = await admin
    .from("cabins")
    .insert({ session_id, name: name.trim(), counselor_name: counselor_name?.trim() || null })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}

export async function PATCH(req: Request) {
  const user = await authorizeDirector();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, name, counselor_name } = await req.json();
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const admin = await createAdminClient();

  // Get old cabin to update campers if name changes
  const { data: oldCabin } = await admin.from("cabins").select("name, session_id").eq("id", id).single();

  const updates: Record<string, string | null> = {};
  if (name !== undefined) updates.name = name.trim();
  if (counselor_name !== undefined) updates.counselor_name = counselor_name?.trim() || null;

  const { data, error } = await admin.from("cabins").update(updates).eq("id", id).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Sync campers if cabin name changed
  if (oldCabin && name !== undefined && name.trim() !== oldCabin.name) {
    await admin
      .from("campers")
      .update({ cabin: name.trim() })
      .eq("session_id", oldCabin.session_id)
      .eq("cabin", oldCabin.name);
  }

  // Sync counselor_name on all campers in this cabin
  if (counselor_name !== undefined && data) {
    await admin
      .from("campers")
      .update({ counselor_name: counselor_name?.trim() || null })
      .eq("session_id", data.session_id)
      .eq("cabin", data.name);
  }

  return NextResponse.json(data);
}

export async function DELETE(req: Request) {
  const user = await authorizeDirector();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const admin = await createAdminClient();

  // Get cabin info to clear campers
  const { data: cabin } = await admin.from("cabins").select("name, session_id").eq("id", id).single();

  if (cabin) {
    await admin
      .from("campers")
      .update({ cabin: null, counselor_name: null })
      .eq("session_id", cabin.session_id)
      .eq("cabin", cabin.name);
  }

  const { error } = await admin.from("cabins").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
