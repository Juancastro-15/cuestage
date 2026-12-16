CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS songs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(180) NOT NULL,
  artist VARCHAR(140),
  original_key VARCHAR(10) NOT NULL DEFAULT 'C',
  bpm INTEGER CHECK (bpm > 0 AND bpm < 300),
  time_signature VARCHAR(10) NOT NULL DEFAULT '4/4',
  content_chordpro TEXT NOT NULL,
  general_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS setlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  event_date DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS setlist_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  setlist_id UUID NOT NULL REFERENCES setlists(id) ON DELETE CASCADE,
  song_id UUID NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  target_key VARCHAR(10),
  bpm_override INTEGER CHECK (bpm_override > 0 AND bpm_override < 300),
  director_cues TEXT,
  UNIQUE (setlist_id, position)
);

CREATE INDEX IF NOT EXISTS idx_setlist_items_order ON setlist_items(setlist_id, position);