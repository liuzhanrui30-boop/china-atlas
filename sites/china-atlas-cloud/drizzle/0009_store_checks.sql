-- Serialize rechecks across workers without holding a transaction over HTTP.
-- These temporary leases contain no account, purchase token or purchase state.
CREATE TABLE atlas_store_checks (
  store TEXT NOT NULL,
  purchase_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  expires INTEGER NOT NULL,
  PRIMARY KEY(store, purchase_id)
);
--> statement-breakpoint
CREATE INDEX atlas_store_check_expiry ON atlas_store_checks(expires);
