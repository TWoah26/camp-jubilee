-- Registration system: family accounts, camper profiles, session registrations, emails

-- Drop old medications table (had different schema referencing campers, not camper_profiles)
DROP TABLE IF EXISTS medications CASCADE;

-- ── Extend users with parent profile fields ────────────────────────────────
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS phone                          text,
  ADD COLUMN IF NOT EXISTS alternate_phone               text,
  ADD COLUMN IF NOT EXISTS address_line1                 text,
  ADD COLUMN IF NOT EXISTS address_line2                 text,
  ADD COLUMN IF NOT EXISTS city                          text,
  ADD COLUMN IF NOT EXISTS state                         text,
  ADD COLUMN IF NOT EXISTS zip                           text,
  ADD COLUMN IF NOT EXISTS church                        text,
  ADD COLUMN IF NOT EXISTS school                        text,
  ADD COLUMN IF NOT EXISTS how_heard                     text,
  ADD COLUMN IF NOT EXISTS relationship_to_campers       text,
  ADD COLUMN IF NOT EXISTS ec_first_name                 text,
  ADD COLUMN IF NOT EXISTS ec_last_name                  text,
  ADD COLUMN IF NOT EXISTS ec_email                      text,
  ADD COLUMN IF NOT EXISTS ec_phone                      text,
  ADD COLUMN IF NOT EXISTS ec_alt_phone                  text,
  ADD COLUMN IF NOT EXISTS ec_relationship               text,
  ADD COLUMN IF NOT EXISTS insurance_company             text,
  ADD COLUMN IF NOT EXISTS insurance_phone               text,
  ADD COLUMN IF NOT EXISTS insurance_subscriber_number   text,
  ADD COLUMN IF NOT EXISTS insurance_group_number        text,
  ADD COLUMN IF NOT EXISTS insurance_insured_name        text,
  ADD COLUMN IF NOT EXISTS profile_complete              boolean DEFAULT false;

-- ── Extend sessions with capacity and grade eligibility ────────────────────
ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS boys_capacity  integer,
  ADD COLUMN IF NOT EXISTS girls_capacity integer,
  ADD COLUMN IF NOT EXISTS grade_min      integer DEFAULT 6,
  ADD COLUMN IF NOT EXISTS grade_max      integer DEFAULT 8;

-- ── Permanent camper profiles ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS camper_profiles (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name       text NOT NULL,
  last_name        text NOT NULL,
  date_of_birth    date,
  gender           text CHECK (gender IN ('male', 'female')),
  phone            text,
  email            text,
  has_allergies    boolean DEFAULT false,
  allergy_details  text,
  has_medications  boolean DEFAULT false,
  has_food_needs   boolean DEFAULT false,
  food_needs_details text,
  created_at       timestamptz DEFAULT now(),
  updated_at       timestamptz DEFAULT now()
);

-- ── Link parents to camper profiles (no approval, auto-linked) ────────────
CREATE TABLE IF NOT EXISTS parent_camper_profile_links (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  camper_profile_id uuid NOT NULL REFERENCES camper_profiles(id) ON DELETE CASCADE,
  created_at        timestamptz DEFAULT now(),
  UNIQUE (parent_id, camper_profile_id)
);

-- ── Medications attached to camper profiles ────────────────────────────────
CREATE TABLE IF NOT EXISTS medications (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  camper_profile_id uuid NOT NULL REFERENCES camper_profiles(id) ON DELETE CASCADE,
  name              text NOT NULL,
  dosage            text,
  frequency         text,
  is_temporary      boolean DEFAULT false,
  notes             text,
  created_at        timestamptz DEFAULT now()
);

-- ── Session registrations ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS registrations (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  camper_profile_id         uuid NOT NULL REFERENCES camper_profiles(id) ON DELETE CASCADE,
  session_id                uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  submitted_by              uuid NOT NULL REFERENCES users(id),
  status                    text NOT NULL DEFAULT 'pending_payment'
                              CHECK (status IN ('pending_payment','confirmed','waitlisted','cancelled')),
  grade_completed           integer,
  tshirt_size               text,
  cabin_mate_request        text,
  tuition_commitment        text CHECK (tuition_commitment IN ('full','double','deposit_only','other')),
  tuition_commitment_amount numeric(10,2),
  deposit_paid              boolean DEFAULT false,
  deposit_paid_at           timestamptz,
  square_order_id           text,
  medical_waiver_agreed     boolean DEFAULT false,
  medical_waiver_signed_at  timestamptz,
  general_waiver_agreed     boolean DEFAULT false,
  general_waiver_signed_at  timestamptz,
  waiver_signer_id          uuid REFERENCES users(id),
  notes                     text,
  created_at                timestamptz DEFAULT now(),
  updated_at                timestamptz DEFAULT now(),
  UNIQUE (camper_profile_id, session_id)
);

-- ── Email templates (editable by directors) ───────────────────────────────
CREATE TABLE IF NOT EXISTS email_templates (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key        text UNIQUE NOT NULL,
  name       text NOT NULL,
  subject    text NOT NULL,
  body       text NOT NULL,
  updated_at timestamptz DEFAULT now()
);

-- ── Scheduled pre-camp emails ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS scheduled_emails (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id uuid NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  template_key    text NOT NULL,
  recipient_email text NOT NULL,
  send_at         timestamptz NOT NULL,
  sent_at         timestamptz,
  status          text DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
  created_at      timestamptz DEFAULT now()
);

-- ── Default email templates ────────────────────────────────────────────────
INSERT INTO email_templates (key, name, subject, body) VALUES

('registration_confirmed', 'Registration Confirmed',
 'Your Camp Jubilee Registration is Confirmed! 🎉',
 E'Hi {{parent_name}},\n\nWe''re so excited that {{camper_name}} will be joining us at Camp Jubilee!\n\nYour $50 deposit has been received and your spot is secured.\n\n**Session:** {{session_name}}\n**Dates:** {{session_dates}}\n**Tuition commitment:** {{tuition_commitment}}\n\nYour remaining balance is due before camp begins. You can make payments at any time through your account at app.campjubilee.org.\n\nIf anything changes with your camper''s medical information or contact details, please keep your profile updated at app.campjubilee.org.\n\nSee you at camp!\n\nThe Camp Jubilee Team'),

('60_day_reminder', '60 Day Reminder',
 'Camp Jubilee is 60 Days Away! 🏕️',
 E'Hi {{parent_name}},\n\nCan you believe camp is just 60 days away? We can''t wait to see {{camper_name}}!\n\n**Session:** {{session_name}}\n**Dates:** {{session_dates}}\n\nA few things to do now:\n- Log in at app.campjubilee.org to make sure all of {{camper_name}}''s information is up to date\n- Make a payment toward your remaining balance if you haven''t already\n\nQuestions? Reply to this email anytime.\n\nThe Camp Jubilee Team'),

('30_day_reminder', '30 Day Reminder',
 'Camp Jubilee is 30 Days Away!',
 E'Hi {{parent_name}},\n\nOne month until the best week of the summer! Here are a few things to take care of:\n\n- Make sure your remaining balance is paid\n- Review and update {{camper_name}}''s medical information at app.campjubilee.org\n- Start thinking about what to pack (packing list coming soon!)\n\n**Session:** {{session_name}}\n**Dates:** {{session_dates}}\n\nThe Camp Jubilee Team'),

('2_week_reminder', '2 Week Reminder',
 'Camp Jubilee is 2 Weeks Away!',
 E'Hi {{parent_name}},\n\nTwo weeks to go! Here''s everything you need to know:\n\n**Session:** {{session_name}}\n**Dates:** {{session_dates}}\n\nPlease make sure:\n- Your balance is paid in full\n- {{camper_name}}''s medical and contact info is current at app.campjubilee.org\n- You have all the items on the packing list ready to go\n\nWe''ll be in touch soon with drop-off details.\n\nThe Camp Jubilee Team'),

('1_week_reminder', '1 Week Reminder',
 'Camp Jubilee is Almost Here! 🎒',
 E'Hi {{parent_name}},\n\nONE WEEK! We are so excited to see {{camper_name}} at camp next week.\n\n**Session:** {{session_name}}\n**Dates:** {{session_dates}}\n\nFinal reminders:\n- Balances should be paid\n- Drop-off information is in your account at app.campjubilee.org\n- Label everything!\n\nSee you soon!\n\nThe Camp Jubilee Team')

ON CONFLICT (key) DO NOTHING;

-- ── RLS policies ───────────────────────────────────────────────────────────
ALTER TABLE camper_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE parent_camper_profile_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE medications ENABLE ROW LEVEL SECURITY;
ALTER TABLE registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE scheduled_emails ENABLE ROW LEVEL SECURITY;

-- camper_profiles: parents see their linked campers; staff see all
CREATE POLICY "parents_read_own_camper_profiles" ON camper_profiles
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM parent_camper_profile_links
            WHERE camper_profile_id = camper_profiles.id AND parent_id = auth.uid())
  );
CREATE POLICY "parents_insert_camper_profiles" ON camper_profiles
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "parents_update_own_camper_profiles" ON camper_profiles
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM parent_camper_profile_links
            WHERE camper_profile_id = camper_profiles.id AND parent_id = auth.uid())
  );
CREATE POLICY "staff_all_camper_profiles" ON camper_profiles
  FOR ALL USING (is_director() OR EXISTS (
    SELECT 1 FROM users WHERE id = auth.uid() AND role = 'nurse'
  ));

-- parent_camper_profile_links
CREATE POLICY "parents_own_profile_links" ON parent_camper_profile_links
  FOR ALL USING (parent_id = auth.uid());
CREATE POLICY "staff_all_profile_links" ON parent_camper_profile_links
  FOR ALL USING (is_director());

-- medications: parents manage their campers'; nurses/directors see all
CREATE POLICY "parents_manage_own_medications" ON medications
  FOR ALL USING (
    EXISTS (SELECT 1 FROM parent_camper_profile_links
            WHERE camper_profile_id = medications.camper_profile_id AND parent_id = auth.uid())
  );
CREATE POLICY "staff_all_medications" ON medications
  FOR ALL USING (is_director() OR EXISTS (
    SELECT 1 FROM users WHERE id = auth.uid() AND role = 'nurse'
  ));

-- registrations: parents see their own; directors see all
CREATE POLICY "parents_own_registrations" ON registrations
  FOR ALL USING (
    submitted_by = auth.uid() OR EXISTS (
      SELECT 1 FROM parent_camper_profile_links
      WHERE camper_profile_id = registrations.camper_profile_id AND parent_id = auth.uid()
    )
  );
CREATE POLICY "staff_all_registrations" ON registrations
  FOR ALL USING (is_director());

-- email_templates: anyone can read; directors manage
CREATE POLICY "read_email_templates" ON email_templates
  FOR SELECT USING (true);
CREATE POLICY "directors_manage_email_templates" ON email_templates
  FOR ALL USING (is_director());

-- scheduled_emails: directors only
CREATE POLICY "directors_manage_scheduled_emails" ON scheduled_emails
  FOR ALL USING (is_director());
