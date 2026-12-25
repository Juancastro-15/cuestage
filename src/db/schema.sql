CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Usuarios y perfiles extendidos
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'musico'
    CHECK (role IN ('director', 'musico')),
  username VARCHAR(60),
  phone VARCHAR(30),
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email_lower
  ON users (LOWER(email));

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower
  ON users (LOWER(username))
  WHERE username IS NOT NULL;

-- Grupos y membresías
CREATE TABLE IF NOT EXISTS groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(140) NOT NULL,
  invite_code VARCHAR(32) NOT NULL UNIQUE,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS group_members (
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL DEFAULT 'musico'
    CHECK (role IN ('director', 'musico')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (group_id, user_id)
);

-- Bloqueos de disponibilidad por grupo y miembro
CREATE TABLE IF NOT EXISTS availability_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason VARCHAR(150) NOT NULL DEFAULT 'No disponible',
  all_day BOOLEAN NOT NULL DEFAULT TRUE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  start_time VARCHAR(5),
  end_time VARCHAR(5),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT availability_blocks_date_range_chk CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_availability_blocks_group_dates
  ON availability_blocks (group_id, start_date, end_date);

-- Canciones y repertorio
CREATE TABLE IF NOT EXISTS songs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID REFERENCES groups(id) ON DELETE CASCADE,
  title VARCHAR(180) NOT NULL,
  artist VARCHAR(140),
  original_key VARCHAR(10) NOT NULL DEFAULT 'C',
  bpm INTEGER CHECK (bpm > 0 AND bpm < 300),
  time_signature VARCHAR(10) NOT NULL DEFAULT '4/4',
  content_chordpro TEXT NOT NULL,
  general_notes TEXT,
  source_global_song_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Eventos / setlists
CREATE TABLE IF NOT EXISTS setlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID REFERENCES groups(id) ON DELETE CASCADE,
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

CREATE INDEX IF NOT EXISTS idx_setlist_items_order
  ON setlist_items (setlist_id, position);