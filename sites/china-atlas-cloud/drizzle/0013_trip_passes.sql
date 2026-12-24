-- The entitlement owns the account link. Only the Play digest, timing and
-- settlement state survive deletion so a restore cannot restart a pass.
CREATE TABLE atlas_play_passes (
  purchase_id TEXT PRIMARY KEY NOT NULL,
  starts_at INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL CHECK(duration_ms > 0),
  latest_start INTEGER NOT NULL,
  settlement TEXT NOT NULL CHECK(settlement IN ('pending','owned','refunded','consumed','cancelled'))
);
