CREATE TABLE atlas_feedback (
  id TEXT PRIMARY KEY NOT NULL,
  receipt_hash TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  message TEXT NOT NULL,
  reply TEXT,
  created INTEGER NOT NULL,
  answered INTEGER
);
--> statement-breakpoint
CREATE INDEX feedback_by_time ON atlas_feedback(created);
--> statement-breakpoint
CREATE INDEX feedback_pending ON atlas_feedback(answered,created);
