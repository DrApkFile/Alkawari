CREATE TABLE IF NOT EXISTS links (
  wallet TEXT PRIMARY KEY,
  chat_id INTEGER NOT NULL,
  linked_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS links_by_chat ON links (chat_id);

CREATE TABLE IF NOT EXISTS link_codes (
  code TEXT PRIMARY KEY,
  wallet TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  verified_at INTEGER,
  linked_at INTEGER
);

CREATE TABLE IF NOT EXISTS cursors (
  chain_id INTEGER PRIMARY KEY,
  block INTEGER NOT NULL,
  latest INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rule_owners (
  chain_id INTEGER NOT NULL,
  executor TEXT NOT NULL,
  rule_id TEXT NOT NULL,
  owner TEXT NOT NULL,
  trigger_kind INTEGER NOT NULL,
  action_token TEXT NOT NULL,
  recipient TEXT NOT NULL,
  trigger_contract TEXT,
  PRIMARY KEY (chain_id, executor, rule_id)
);

CREATE TABLE IF NOT EXISTS sent (
  event_key TEXT PRIMARY KEY,
  chain_id INTEGER NOT NULL,
  block_number INTEGER NOT NULL,
  block_timestamp INTEGER NOT NULL,
  sent_at_ms INTEGER NOT NULL,
  message_id INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sent_by_time ON sent (sent_at_ms);

CREATE TABLE IF NOT EXISTS runs (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  last_run_at_ms INTEGER NOT NULL,
  last_ok INTEGER NOT NULL,
  last_problem TEXT
);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);
