import { createClient, createAdminClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { registration_id } = await req.json();
  const now = new Date().toISOString();

  const admin = await createAdminClient();

  // Verify this registration belongs to the authenticated user
  const { data: ownership } = await admin
    .from("registrations")
    .select("id")
    .eq("id", registration_id)
    .eq("submitted_by", user.id)
    .single();
  if (!ownership) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { error } = await admin
    .from("registrations")
    .update({
      medical_waiver_agreed: true,
      medical_waiver_signed_at: now,
      general_waiver_agreed: true,
      general_waiver_signed_at: now,
      waiver_signer_id: user.id,
    })
    .eq("id", registration_id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
