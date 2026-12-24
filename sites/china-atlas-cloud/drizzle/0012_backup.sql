CREATE TABLE atlas_backup_state (
  account TEXT PRIMARY KEY NOT NULL REFERENCES atlas_travelers(home) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 0,
  generation INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 0,
  notes INTEGER NOT NULL DEFAULT 0,
  writer TEXT,
  receipt TEXT
);
--> statement-breakpoint
CREATE TABLE atlas_backup_items (
  account TEXT NOT NULL REFERENCES atlas_backup_state(account) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('city','region','favourites','checklist','spending','settings')),
  item_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  deleted INTEGER NOT NULL CHECK (deleted IN (0,1)),
  payload TEXT,
  PRIMARY KEY(account,kind,item_id),
  CHECK ((deleted=1 AND payload IS NULL) OR
         (deleted=0 AND payload IS NOT NULL AND length(CAST(payload AS BLOB))<=100000))
);
--> statement-breakpoint
CREATE INDEX atlas_backup_expiry ON atlas_backup_items(updated) WHERE deleted=1;
