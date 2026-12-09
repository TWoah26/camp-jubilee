ALTER TABLE campers ADD COLUMN IF NOT EXISTS registration_id uuid REFERENCES registrations(id) ON DELETE SET NULL;
