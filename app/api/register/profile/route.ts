import { createClient, createAdminClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const {
    phone, alternate_phone, address_line1, address_line2, city, state, zip,
    church, school, how_heard, referred_by, relationship_to_campers,
    ec_first_name, ec_last_name, ec_email, ec_phone, ec_alt_phone, ec_relationship,
    insurance_company, insurance_phone, insurance_subscriber_number,
    insurance_group_number, insurance_insured_name,
  } = body;

  // Always use the authenticated user's ID, never trust client-supplied user_id
  const admin = await createAdminClient();
  const { error } = await admin.from("users").update({
    phone, alternate_phone, address_line1, address_line2, city, state, zip,
    church, school, how_heard, referred_by: referred_by || null, relationship_to_campers,
    ec_first_name, ec_last_name, ec_email, ec_phone, ec_alt_phone, ec_relationship,
    insurance_company, insurance_phone, insurance_subscriber_number,
    insurance_group_number, insurance_insured_name,
  }).eq("id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const requiredFields = [
    phone, address_line1, city, state, zip, church, school, relationship_to_campers,
    ec_first_name, ec_last_name, ec_phone, ec_relationship, insurance_company,
    insurance_subscriber_number, insurance_group_number, insurance_insured_name,
  ];
  const profile_complete = requiredFields.every(f => typeof f === "string" && f.trim() !== "");

  await admin.from("users").update({ profile_complete }).eq("id", user.id);

  return NextResponse.json({ success: true, profile_complete });
}
