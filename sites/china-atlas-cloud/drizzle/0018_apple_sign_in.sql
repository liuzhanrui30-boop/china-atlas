-- This private table is never part of a data export. NULL means verified
-- sign-in without a usable refresh grant (including a failed exchange).
CREATE TABLE atlas_apple_tokens (
  identity TEXT PRIMARY KEY NOT NULL REFERENCES atlas_identities(identity) ON DELETE CASCADE,
  client TEXT NOT NULL,
  sealed TEXT
);
--> statement-breakpoint
-- Keep the existing session format and associate only new Apple sessions.
CREATE TABLE atlas_apple_sessions (
  digest TEXT PRIMARY KEY NOT NULL REFERENCES atlas_sessions(digest) ON DELETE CASCADE,
  identity TEXT NOT NULL REFERENCES atlas_identities(identity) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX atlas_apple_session_identity ON atlas_apple_sessions(identity);
--> statement-breakpoint
-- A retry of an old notification must not close a later sign-in.
CREATE TABLE atlas_apple_events (
  event TEXT PRIMARY KEY NOT NULL,
  identity TEXT NOT NULL REFERENCES atlas_identities(identity) ON DELETE CASCADE,
  receipt TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX atlas_apple_event_identity ON atlas_apple_events(identity);
--> statement-breakpoint
-- Some SQLite import and maintenance connections disable foreign keys.
CREATE TRIGGER atlas_forget_apple AFTER DELETE ON atlas_identities WHEN OLD.provider='apple'
BEGIN
  DELETE FROM atlas_apple_tokens WHERE identity=OLD.identity;
  DELETE FROM atlas_apple_sessions WHERE identity=OLD.identity;
  DELETE FROM atlas_apple_events WHERE identity=OLD.identity;
END;
--> statement-breakpoint
CREATE TRIGGER atlas_forget_apple_session AFTER DELETE ON atlas_sessions
BEGIN
  DELETE FROM atlas_apple_sessions WHERE digest=OLD.digest;
END;
