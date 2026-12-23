-- Add waitlist_only flag to sessions
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS waitlist_only boolean NOT NULL DEFAULT false;

-- Waitlist confirmation email
INSERT INTO email_templates (key, subject, body)
VALUES (
  'registration_waitlisted',
  'You''re on the Waitlist for {{session_name}}',
  'Hi {{parent_name}},

Thank you for registering {{camper_name}} for **{{session_name}}** ({{session_dates}}).

We''ve received your registration, but this session is currently full. {{camper_name}} has been added to our waitlist.

**What happens next?**
If a spot opens up, we''ll contact you right away. If we''re unable to offer a spot before camp, your deposit will not be charged.

If you have any questions, reply to this email or reach us at info@campjubilee.org.

The Camp Jubilee Team'
)
ON CONFLICT (key) DO NOTHING;

-- Late registration "camp is soon" email (sent when parent registers within 7 days of camp)
INSERT INTO email_templates (key, subject, body)
VALUES (
  'camp_is_soon',
  'Camp is Almost Here — Everything You Need to Know',
  'Hi {{parent_name}},

You''re registered! **{{camper_name}}** is all set for **{{session_name}}** ({{session_dates}}). Since camp is just around the corner, here''s everything you need in one place.

**Arrival**
Drop-off is Sunday afternoon. Watch for the specific time in our final communication from camp leadership.

**What to Pack**
- Bedding (twin sheets or sleeping bag + pillow)
- Toiletries and towel
- Modest swimwear
- Comfortable clothes for outdoor activities
- Bible and notebook
- Sunscreen and bug spray
- Any required medications (labeled and given to nurse at check-in)
- Water bottle
- Spending money for the camp store (your camper already has a store balance — check your account)

**What NOT to Bring**
- Cell phones or electronics
- Junk food or candy
- Anything valuable you''d be devastated to lose

**Store Account**
{{camper_name}} has a store balance ready to use at the Camp Jubilee store. You can add more funds from your parent dashboard anytime before or during camp.

**Check-In**
Our staff will be ready at the gate. Have a copy of your registration confirmation handy. The nurse will collect any medications at check-in.

**Questions?**
Reply to this email or contact us at info@campjubilee.org.

We can''t wait to see {{camper_name}} at camp!

The Camp Jubilee Team'
)
ON CONFLICT (key) DO NOTHING;
