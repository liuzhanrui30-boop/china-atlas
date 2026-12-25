-- The entitlement owns the account link. Only digests of transaction IDs
-- are stored. Subscription rows have no pass interval.
CREATE TABLE atlas_storekit (
  purchase_id TEXT PRIMARY KEY NOT NULL,
  store TEXT NOT NULL DEFAULT 'apple' CHECK(store='apple'),
  sandbox INTEGER NOT NULL CHECK(sandbox IN (0,1)),
  signed_at INTEGER NOT NULL,
  purchased_at INTEGER NOT NULL,
  transaction_hash TEXT NOT NULL,
  starts_at INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  latest_start INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY(store,purchase_id) REFERENCES atlas_entitlements(store,purchase_id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX atlas_storekit_environment ON atlas_storekit(sandbox,purchase_id);
--> statement-breakpoint
CREATE TRIGGER atlas_remove_storekit AFTER DELETE ON atlas_entitlements WHEN OLD.store='apple'
BEGIN
  DELETE FROM atlas_storekit WHERE purchase_id=OLD.purchase_id;
END;
