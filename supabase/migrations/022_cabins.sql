CREATE TABLE IF NOT EXISTS cabins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  name text NOT NULL,
  counselor_name text,
  created_at timestamptz DEFAULT now(),
  UNIQUE(session_id, name)
);

ALTER TABLE cabins ENABLE ROW LEVEL SECURITY;

CREATE POLICY "directors_manage_cabins" ON cabins FOR ALL USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role IN ('director', 'administrator'))
);
