-- The original digest remains valid for key-based travelers. New sign-ins use sessions.
ALTER TABLE atlas_travelers ADD COLUMN free_used INTEGER NOT NULL DEFAULT 0 CHECK (free_used BETWEEN 0 AND 5);
--> statement-breakpoint
ALTER TABLE atlas_travelers ADD COLUMN question_day INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE atlas_travelers ADD COLUMN answered_today INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE atlas_sessions (
  digest TEXT PRIMARY KEY NOT NULL,
  home TEXT NOT NULL REFERENCES atlas_travelers(home) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX atlas_session_owner ON atlas_sessions(home);
--> statement-breakpoint
CREATE INDEX atlas_session_expiry ON atlas_sessions(expires);
--> statement-breakpoint
CREATE TABLE atlas_identities (
  identity TEXT PRIMARY KEY NOT NULL,
  home TEXT NOT NULL REFERENCES atlas_travelers(home) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  UNIQUE(home, provider)
);
--> statement-breakpoint
-- No account id, provider, timestamp, contact details or other metadata survives deletion.
CREATE TABLE atlas_free_history (
  identity TEXT PRIMARY KEY NOT NULL,
  used INTEGER NOT NULL CHECK (used BETWEEN 1 AND 5)
);
--> statement-breakpoint
CREATE TABLE atlas_challenges (
  digest TEXT PRIMARY KEY NOT NULL,
  provider TEXT NOT NULL,
  link_home TEXT REFERENCES atlas_travelers(home) ON DELETE CASCADE,
  identity TEXT UNIQUE,
  proof TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX atlas_challenge_expiry ON atlas_challenges(expires);
--> statement-breakpoint
CREATE INDEX atlas_challenge_owner ON atlas_challenges(link_home);
--> statement-breakpoint
-- Only the future store verifier writes these records. Purchase identifiers are
-- scoped to a store. No platform-specific product or token format is assumed.
CREATE TABLE atlas_entitlements (
  store TEXT NOT NULL,
  purchase_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  home TEXT NOT NULL REFERENCES atlas_travelers(home) ON DELETE CASCADE,
  state TEXT NOT NULL,
  member_until INTEGER NOT NULL,
  verified_at INTEGER NOT NULL,
  PRIMARY KEY(store, purchase_id)
);
--> statement-breakpoint
CREATE INDEX atlas_entitlement_owner ON atlas_entitlements(home, member_until);
--> statement-breakpoint
-- Short-lived admission only. A hold is never an answered question.
CREATE TABLE atlas_question_holds (
  id TEXT PRIMARY KEY NOT NULL,
  home TEXT NOT NULL REFERENCES atlas_travelers(home) ON DELETE CASCADE,
  period INTEGER NOT NULL,
  free INTEGER NOT NULL CHECK (free IN (0,1)),
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX atlas_hold_owner ON atlas_question_holds(home, expires);
--> statement-breakpoint
CREATE INDEX atlas_hold_expiry ON atlas_question_holds(expires);
