import { createAdminClient } from "@/lib/supabase/server";

export async function syncCamperFromRegistration(registrationId: string) {
  const supabase = await createAdminClient();

  // Fetch registration + camper profile
  const { data: reg, error: regErr } = await supabase
    .from("registrations")
    .select(`
      id,
      session_id,
      grade_completed,
      tshirt_size,
      tuition_commitment,
      tuition_commitment_amount,
      submitted_by,
      camper_profile_id,
      camper_profile:camper_profiles(
        id, first_name, last_name, date_of_birth, gender,
        has_allergies, allergy_details, has_food_needs, food_needs_details,
        medications(name, dosage, frequency, notes)
      )
    `)
    .eq("id", registrationId)
    .single();

  if (regErr || !reg) {
    console.error("syncCamperFromRegistration: fetch failed", regErr);
    return;
  }

  const profile = reg.camper_profile as any;
  if (!profile) {
    console.error("syncCamperFromRegistration: no camper profile on reg", registrationId);
    return;
  }

  // Get parent ID: prefer parent_camper_profile_links, fall back to submitted_by
  let parentId: string = reg.submitted_by;
  const { data: parentLink } = await supabase
    .from("parent_camper_profile_links")
    .select("parent_id")
    .eq("camper_profile_id", reg.camper_profile_id)
    .maybeSingle();
  if (parentLink?.parent_id) parentId = parentLink.parent_id;

  if (!parentId) {
    console.error("syncCamperFromRegistration: no parent ID for reg", registrationId);
    return;
  }

  // Build medications summary string
  const meds = (profile.medications ?? []) as any[];
  const medsText = meds.length > 0
    ? meds.map((m: any) => [m.name, m.dosage, m.frequency, m.notes].filter(Boolean).join(" – ")).join("; ")
    : null;

  // Build dietary string
  const dietary = [
    profile.has_allergies && profile.allergy_details ? `Allergies: ${profile.allergy_details}` : null,
    profile.has_food_needs && profile.food_needs_details ? `Food needs: ${profile.food_needs_details}` : null,
  ].filter(Boolean).join("; ") || null;

  // Check if legacy camper record already exists for this registration
  const { data: existing } = await supabase
    .from("campers")
    .select("id")
    .eq("registration_id", registrationId)
    .maybeSingle();

  let camperId: string;

  if (existing) {
    await supabase.from("campers").update({
      first_name: profile.first_name,
      last_name: profile.last_name,
      dob: profile.date_of_birth ?? null,
      session_id: reg.session_id,
      grade: reg.grade_completed ? String(reg.grade_completed) : null,
      shirt_size: reg.tshirt_size ?? null,
      dietary_restrictions: dietary,
      medications: medsText,
      tuition_commitment: reg.tuition_commitment_amount ?? 0,
    }).eq("id", existing.id);
    camperId = existing.id;
  } else {
    const { data: newCamper, error: insertErr } = await supabase
      .from("campers")
      .insert({
        first_name: profile.first_name,
        last_name: profile.last_name,
        dob: profile.date_of_birth ?? null,
        session_id: reg.session_id,
        grade: reg.grade_completed ? String(reg.grade_completed) : null,
        shirt_size: reg.tshirt_size ?? null,
        dietary_restrictions: dietary,
        medications: medsText,
        tuition_commitment: reg.tuition_commitment_amount ?? 0,
        store_balance: 0,
        is_staff: false,
        registration_id: registrationId,
      })
      .select("id")
      .single();

    if (insertErr || !newCamper) {
      console.error("syncCamperFromRegistration: insert failed", insertErr);
      return;
    }
    camperId = newCamper.id;
  }

  // Link parent to legacy camper record
  const { error: linkErr } = await supabase
    .from("parent_camper_links")
    .upsert(
      { parent_id: parentId, camper_id: camperId, approved: true },
      { onConflict: "parent_id,camper_id" }
    );

  if (linkErr) {
    console.error("syncCamperFromRegistration: parent link failed", linkErr);
  }
}
