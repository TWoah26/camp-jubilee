import { createAdminClient, createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: profile } = await supabase.from("users").select("role").eq("id", user.id).single();
  if (!profile || !["director", "administrator"].includes(profile.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { registration_id } = await req.json();
  if (!registration_id) return NextResponse.json({ error: "Missing registration_id" }, { status: 400 });

  const admin = await createAdminClient();
  const now = new Date().toISOString();

  const { error } = await admin
    .from("registrations")
    .update({ deposit_paid: true, deposit_paid_at: now, status: "confirmed" })
    .eq("id", registration_id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  try {
    const { syncCamperFromRegistration } = await import("@/lib/sync-camper-from-registration");
    await syncCamperFromRegistration(registration_id);
  } catch (e) {
    console.error("syncCamperFromRegistration failed:", e);
  }

  return NextResponse.json({ success: true });
}
