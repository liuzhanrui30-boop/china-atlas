-- Keep the signing time of a pass settlement when its account is deleted.
-- No row means that a pre-0021 settlement has no known signing time.
CREATE TABLE atlas_apple_pass_updates (
  purchase_id TEXT PRIMARY KEY NOT NULL REFERENCES atlas_apple_passes(purchase_id) ON DELETE CASCADE,
  signed_at INTEGER NOT NULL
);
--> statement-breakpoint
-- 0020 inserts the orphan before the bound StoreKit row is removed.
CREATE TRIGGER atlas_keep_pass_update AFTER INSERT ON atlas_apple_passes
BEGIN
  INSERT INTO atlas_apple_pass_updates(purchase_id,signed_at)
    SELECT purchase_id,signed_at FROM atlas_storekit WHERE purchase_id=NEW.purchase_id AND duration_ms>0;
END;
--> statement-breakpoint
-- Restoring a pass moves its signing time back to atlas_storekit. Also
-- clear the unbound copy on connections with foreign keys disabled.
CREATE TRIGGER atlas_forget_pass_update AFTER DELETE ON atlas_apple_passes
BEGIN
  DELETE FROM atlas_apple_pass_updates WHERE purchase_id=OLD.purchase_id;
END;
