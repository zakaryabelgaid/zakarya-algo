-- Zakarya Algo admin database - initial schema (SQLite/libSQL)

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS lessons (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  year INTEGER NOT NULL CHECK (year IN (1, 2)),
  semester INTEGER CHECK (semester IN (1, 2) OR semester IS NULL),
  order_index INTEGER NOT NULL,
  minutes INTEGER NOT NULL DEFAULT 20,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  is_override INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE TABLE IF NOT EXISTS lesson_translations (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  lang TEXT NOT NULL CHECK (lang IN ('fr', 'ar', 'en')),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  is_override INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  UNIQUE (lesson_id, lang)
);

CREATE TABLE IF NOT EXISTS exercises (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  lang TEXT NOT NULL CHECK (lang IN ('fr', 'ar', 'en')),
  number INTEGER NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('easy', 'medium', 'hard')),
  type TEXT NOT NULL CHECK (type IN ('write', 'predict', 'bug')),
  statement TEXT NOT NULL,
  hint TEXT,
  solution TEXT,
  explanation TEXT,
  starter_code TEXT,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  order_index INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  UNIQUE (lesson_id, lang, number)
);

CREATE TABLE IF NOT EXISTS study_tips (
  id TEXT PRIMARY KEY,
  lang TEXT NOT NULL CHECK (lang IN ('fr', 'ar', 'en')),
  title TEXT NOT NULL,
  ordered INTEGER NOT NULL DEFAULT 1,
  items TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS cheatsheet_sections (
  id TEXT PRIMARY KEY,
  lang TEXT NOT NULL CHECK (lang IN ('fr', 'ar', 'en')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS resources (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  title_fr TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  title_en TEXT NOT NULL,
  description_fr TEXT NOT NULL,
  description_ar TEXT NOT NULL,
  description_en TEXT NOT NULL,
  attribution TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS content_versions (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  lang TEXT,
  operation TEXT NOT NULL,
  snapshot TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  actor TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activity_log (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  details TEXT,
  created_at INTEGER NOT NULL,
  actor TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  csrf_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  ip_hash TEXT,
  user_agent_hash TEXT
);

CREATE TABLE IF NOT EXISTS login_attempts (
  id TEXT PRIMARY KEY,
  ip_hash TEXT NOT NULL,
  attempted_at INTEGER NOT NULL,
  success INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS analytics_events (
  id TEXT PRIMARY KEY,
  event_key TEXT UNIQUE,
  event_type TEXT NOT NULL,
  path TEXT NOT NULL,
  lesson_slug TEXT,
  lang TEXT,
  visitor_hash TEXT,
  session_hash TEXT,
  device TEXT,
  browser TEXT,
  referrer_type TEXT,
  search_query TEXT,
  result_count INTEGER,
  metadata TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_lesson_translations_lang
  ON lesson_translations(lang, status);
CREATE INDEX IF NOT EXISTS idx_exercises_lesson
  ON exercises(lesson_id, lang, number);
CREATE INDEX IF NOT EXISTS idx_versions_entity
  ON content_versions(entity_type, entity_id, created_at);
CREATE INDEX IF NOT EXISTS idx_activity_created
  ON activity_log(created_at);
CREATE INDEX IF NOT EXISTS idx_sessions_token
  ON admin_sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip
  ON login_attempts(ip_hash, attempted_at);
CREATE INDEX IF NOT EXISTS idx_analytics_created
  ON analytics_events(created_at);
CREATE INDEX IF NOT EXISTS idx_analytics_type_created
  ON analytics_events(event_type, created_at);
CREATE INDEX IF NOT EXISTS idx_analytics_path_created
  ON analytics_events(path, created_at);
CREATE INDEX IF NOT EXISTS idx_analytics_lesson_created
  ON analytics_events(lesson_slug, created_at);
