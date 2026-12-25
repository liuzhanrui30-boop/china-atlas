-- A digest protects even a purchase that has not been delivered yet.
-- Old installations have only store_ref. Index just the pending handles.
ALTER TABLE atlas_travelers ADD COLUMN apple_token_hash TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX atlas_apple_token_owner ON atlas_travelers(apple_token_hash) WHERE apple_token_hash IS NOT NULL;
--> statement-breakpoint
CREATE INDEX atlas_apple_unindexed ON atlas_travelers(store_ref) WHERE apple_token_hash IS NULL AND store_ref IS NOT NULL;
--> statement-breakpoint
-- Only an unbound pass needs this row. The existing 0019 cascade still
-- removes the signed lookup metadata for both types of purchase.
CREATE TABLE atlas_apple_passes (
  purchase_id TEXT PRIMARY KEY NOT NULL,
  starts_at INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL CHECK(duration_ms>0),
  latest_start INTEGER NOT NULL,
  settlement TEXT NOT NULL CHECK(settlement IN ('owned','refunded','consumed'))
);
--> statement-breakpoint
CREATE TRIGGER atlas_keep_apple_pass BEFORE DELETE ON atlas_entitlements WHEN OLD.store='apple'
BEGIN
  INSERT INTO atlas_apple_passes(purchase_id,starts_at,duration_ms,latest_start,settlement)
    SELECT purchase_id,starts_at,duration_ms,latest_start,
      CASE WHEN OLD.state IN ('refunded','revoked','replaced') THEN 'refunded'
           WHEN OLD.state='expired' THEN 'consumed' ELSE 'owned' END
    FROM atlas_storekit WHERE purchase_id=OLD.purchase_id AND duration_ms>0;
END;
