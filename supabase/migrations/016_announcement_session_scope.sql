-- Tie announcements to a specific session so old ones don't bleed into future years
ALTER TABLE announcements
  ADD COLUMN IF NOT EXISTS session_id uuid REFERENCES sessions(id) ON DELETE SET NULL;
