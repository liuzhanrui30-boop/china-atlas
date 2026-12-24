-- A random handle for a store's obfuscated account ID. It is erased together
-- with the traveler. No record of a deleted subscriber or purchase is retained.
ALTER TABLE atlas_travelers ADD COLUMN store_ref TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX atlas_store_account_ref ON atlas_travelers(store_ref);
