-- Comments on photos (/photography/<id>/). No accounts: a display name and a body.
-- ip_hash (SHA-256 of the poster's IP) is only used for rate limiting.
CREATE TABLE comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  photo_id TEXT NOT NULL,
  name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  ip_hash TEXT NOT NULL
);

CREATE INDEX comments_by_photo ON comments (photo_id, created_at);
CREATE INDEX comments_by_ip ON comments (ip_hash, created_at);
