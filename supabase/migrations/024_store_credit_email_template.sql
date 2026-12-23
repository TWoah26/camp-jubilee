-- Insert the store_credit_added email template if it doesn't already exist
INSERT INTO email_templates (key, subject, body)
VALUES (
  'store_credit_added',
  'Funds Added to {{camper_name}}''s Camp Store Account',
  'Hi {{parent_name}},

We''ve received your payment and added funds to {{camper_name}}''s camp store account.

**Amount Added:** {{amount_added}}
**New Balance:** {{new_balance}}

Your camper can use their balance at the Camp Jubilee store during the week of camp. Every camper also starts with a $25 default balance from camp.

If you have any questions, reply to this email or contact us at info@campjubilee.org.

See you at camp!

The Camp Jubilee Team'
)
ON CONFLICT (key) DO NOTHING;
