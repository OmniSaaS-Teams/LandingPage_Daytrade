CREATE TABLE agenda_sessions (
  token_hash text PRIMARY KEY,
  credential_hash text NOT NULL,
  expires_at integer NOT NULL
);
CREATE INDEX agenda_sessions_expiry ON agenda_sessions(expires_at);
