-- Drop the blanket unique constraint so cancelled registrations don't block re-registration
ALTER TABLE registrations DROP CONSTRAINT IF EXISTS registrations_camper_profile_id_session_id_key;

-- Replace with a partial unique index that only covers active registrations
CREATE UNIQUE INDEX IF NOT EXISTS registrations_active_unique
  ON registrations(camper_profile_id, session_id)
  WHERE status NOT IN ('cancelled');
