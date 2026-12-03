-- Patch: replace old medications table with new camper_profile-based one.
-- The old table (if any) referenced campers; the new one references camper_profiles.

-- Drop old table and any dependent policies/foreign keys
DROP TABLE IF EXISTS medications CASCADE;

-- Recreate with correct schema
CREATE TABLE medications (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  camper_profile_id uuid NOT NULL REFERENCES camper_profiles(id) ON DELETE CASCADE,
  name              text NOT NULL,
  dosage            text,
  frequency         text,
  is_temporary      boolean DEFAULT false,
  notes             text,
  created_at        timestamptz DEFAULT now()
);

-- RLS
ALTER TABLE medications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "parents_manage_own_medications" ON medications
  FOR ALL USING (
    EXISTS (SELECT 1 FROM parent_camper_profile_links
            WHERE camper_profile_id = medications.camper_profile_id AND parent_id = auth.uid())
  );

CREATE POLICY "staff_all_medications" ON medications
  FOR ALL USING (is_director() OR EXISTS (
    SELECT 1 FROM users WHERE id = auth.uid() AND role = 'nurse'
  ));
