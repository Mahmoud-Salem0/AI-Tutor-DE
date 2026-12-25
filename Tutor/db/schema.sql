-- ============================================================================
-- DeutschMeister AI 2.0 — Production Relational Database Schema
-- Compatible with PostgreSQL 15+ and SQLite 3.40+ (with minimal type mapping)
-- Strict per-user isolation via user_id foreign keys & row-level scoping
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  preferred_name TEXT DEFAULT '',
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'learner' CHECK (role IN ('admin', 'learner')),
  active INTEGER NOT NULL DEFAULT 1,
  cefr_level TEXT NOT NULL DEFAULT 'B1' CHECK (cefr_level IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  help_lang TEXT NOT NULL DEFAULT 'de' CHECK (help_lang IN ('de', 'en', 'ar')),
  learning_goal TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  user_agent TEXT DEFAULT '',
  ip_address TEXT DEFAULT '',
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_memory (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  identity_json TEXT NOT NULL DEFAULT '{}',
  proficiency_json TEXT NOT NULL DEFAULT '{}',
  conversation_summaries_json TEXT NOT NULL DEFAULT '[]',
  interests_topics_json TEXT NOT NULL DEFAULT '[]',
  vocabulary_learned_json TEXT NOT NULL DEFAULT '[]',
  grammar_weaknesses_json TEXT NOT NULL DEFAULT '{}',
  repeated_mistakes_json TEXT NOT NULL DEFAULT '[]',
  pronunciation_observations_json TEXT NOT NULL DEFAULT '[]',
  previous_recommendations_json TEXT NOT NULL DEFAULT '[]',
  progress_achievements_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS conversation_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scenario TEXT NOT NULL,
  cefr_level TEXT NOT NULL,
  provider_used TEXT DEFAULT '',
  model_used TEXT DEFAULT '',
  turns_count INTEGER NOT NULL DEFAULT 0,
  duration_sec INTEGER NOT NULL DEFAULT 0,
  summary_de TEXT DEFAULT '',
  open_threads_json TEXT NOT NULL DEFAULT '[]',
  transcript_json TEXT NOT NULL DEFAULT '[]',
  started_at TEXT NOT NULL,
  ended_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_conv_user_ended ON conversation_sessions(user_id, ended_at DESC);

CREATE TABLE IF NOT EXISTS session_reports (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES conversation_sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  estimated_cefr TEXT NOT NULL,
  overall_score INTEGER NOT NULL,
  measured_metrics_json TEXT NOT NULL DEFAULT '{}',
  ai_estimates_json TEXT NOT NULL DEFAULT '{}',
  strengths_json TEXT NOT NULL DEFAULT '[]',
  mistakes_json TEXT NOT NULL DEFAULT '[]',
  improvements_json TEXT NOT NULL DEFAULT '[]',
  recommendations_json TEXT NOT NULL DEFAULT '[]',
  comparison_json TEXT NOT NULL DEFAULT '{}',
  next_topic_recommendation_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reports_user_created ON session_reports(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS mistake_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id TEXT REFERENCES conversation_sessions(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  rule_type TEXT NOT NULL DEFAULT 'Regel',
  original_text TEXT NOT NULL,
  corrected_text TEXT NOT NULL,
  explanation_de TEXT NOT NULL,
  native_alternative TEXT DEFAULT '',
  example_de TEXT DEFAULT '',
  priority TEXT NOT NULL DEFAULT 'Hoch',
  occurrence_count INTEGER NOT NULL DEFAULT 1,
  resolved INTEGER NOT NULL DEFAULT 0,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mistakes_user_cat ON mistake_records(user_id, category);

CREATE TABLE IF NOT EXISTS user_vocabulary (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  german TEXT NOT NULL,
  english TEXT DEFAULT '',
  arabic TEXT DEFAULT '',
  example_de TEXT DEFAULT '',
  synonyms_json TEXT NOT NULL DEFAULT '[]',
  collocations_json TEXT NOT NULL DEFAULT '[]',
  grammar_info TEXT DEFAULT '',
  revision_status TEXT NOT NULL DEFAULT 'new',
  srs_interval INTEGER NOT NULL DEFAULT 1,
  srs_ease REAL NOT NULL DEFAULT 2.5,
  next_review_at TEXT,
  learned_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_vocab_user ON user_vocabulary(user_id);

CREATE TABLE IF NOT EXISTS user_feedback (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id TEXT,
  target_type TEXT NOT NULL CHECK (target_type IN ('tutor_reply', 'correction', 'translation', 'naturalness', 'recommendation')),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT DEFAULT '',
  context_snippet TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS improvement_log (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('user_preference', 'pedagogy_rule', 'provider_routing')),
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  issue_summary TEXT NOT NULL,
  root_cause TEXT NOT NULL,
  proposed_change TEXT NOT NULL,
  validation_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (validation_status IN ('pending_review', 'approved', 'rejected', 'applied')),
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_provider_configs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  region TEXT NOT NULL,
  model TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  priority INTEGER NOT NULL DEFAULT 50,
  german_quality_score INTEGER NOT NULL DEFAULT 80,
  est_cost_per_1k_usd REAL NOT NULL DEFAULT 0.001,
  task_roles_json TEXT NOT NULL DEFAULT '["live_voice","grammar_analysis","translation","session_report"]',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_provider_telemetry (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL REFERENCES ai_provider_configs(id) ON DELETE CASCADE,
  model TEXT NOT NULL,
  task_type TEXT NOT NULL,
  latency_ms INTEGER NOT NULL,
  success INTEGER NOT NULL,
  http_status INTEGER DEFAULT 200,
  est_tokens INTEGER DEFAULT 0,
  est_cost_usd REAL DEFAULT 0,
  error_message TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS system_audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT,
  action TEXT NOT NULL,
  target_type TEXT DEFAULT '',
  target_id TEXT DEFAULT '',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS retention_policies (
  id TEXT PRIMARY KEY,
  conversation_retention_days INTEGER NOT NULL DEFAULT 365,
  error_log_retention_days INTEGER NOT NULL DEFAULT 90,
  auto_backup_enabled INTEGER NOT NULL DEFAULT 1,
  registration_mode TEXT NOT NULL DEFAULT 'admin_only' CHECK (registration_mode IN ('admin_only', 'open')),
  updated_at TEXT NOT NULL
);
