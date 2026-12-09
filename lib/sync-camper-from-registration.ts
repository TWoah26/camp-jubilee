import { createAdminClient } from "@/lib/supabase/server";

/**
 * When a registration is confirmed, creates (or updates) a camper record in the
 * legacy campers table and links the parent — so all in-camp tools (store,
 * check-in, medical, photos, messaging) see the camper immediately.
 */
export async function syncCamperFromRegistration(registrationId: string) {
  const supabase = await createAdminClient();

  // Fetch everything we need in one query
  const { data: reg, error } = await supabase
    .from("registrations")
    .select(`
      id,
      session_id,
      grade_completed,
      tshirt_size,
      tuition_commitment,
      tuition_commitment_amount,
      submitted_by,
      camper_profile:camper_profiles(
        id, first_name, last_name, date_of_birth, gender,
        has_allergies, allergy_details, has_food_needs, food_needs_details,
        medications(name, dosage, frequency, notes)
      ),
      parent_link:parent_camper_profile_links(parent_id)
    `)
    .eq("id", registrationId)
    .single();

  if (error || !reg) {
    console.error("syncCamperFromRegistration: could not fetch registration", error);
    return;
  }

  const profile = reg.camper_profile as any;
  const parentId = (reg as any).parent_link?.[0]?.parent_id ?? reg.submitted_by;
  if (!profile) { console.error("syncCamperFromRegistration: no camper profile on registration", registrationId); return; }
  if (!parentId) { console.error("syncCamperFromRegistration: no parent ID for registration", registrationId); return; }

  // Build medications summary string for the legacy field
  const meds = (profile.medications ?? []) as any[];
  const medsText = meds.length > 0
    ? meds.map((m: any) => [m.name, m.dosage, m.frequency, m.notes].filter(Boolean).join(" – ")).join("; ")
    : null;

  // Build dietary restrictions from allergy + food needs
  const dietary = [
    profile.has_allergies && profile.allergy_details ? `Allergies: ${profile.allergy_details}` : null,
    profile.has_food_needs && profile.food_needs_details ? `Food needs: ${profile.food_needs_details}` : null,
  ].filter(Boolean).join("; ") || null;

  // Check if a camper record already exists for this registration
  const { data: existing } = await supabase
    .from("campers")
    .select("id")
    .eq("registration_id", registrationId)
    .maybeSingle();

  let camperId: string;

  if (existing) {
    // Update in case profile info changed
    await supabase
      .from("campers")
      .update({
        first_name: profile.first_name,
        last_name: profile.last_name,
        dob: profile.date_of_birth ?? null,
        session_id: reg.session_id,
        grade: reg.grade_completed ? String(reg.grade_completed) : null,
        shirt_size: reg.tshirt_size ?? null,
        dietary_restrictions: dietary,
        medications: medsText,
        tuition_commitment: reg.tuition_commitment_amount ?? 0,
      })
      .eq("id", existing.id);
    camperId = existing.id;
  } else {
    // Create new camper record
    const { data: newCamper, error: createErr } = await supabase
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

    if (createErr || !newCamper) {
      console.error("syncCamperFromRegistration: failed to create camper", createErr);
      return;
    }
    camperId = newCamper.id;
  }

  // Ensure parent is linked (approved immediately — they registered, so it's pre-approved)
  await supabase
    .from("parent_camper_links")
    .upsert(
      { parent_id: parentId, camper_id: camperId, approved: true },
      { onConflict: "parent_id,camper_id" }
    );
}
