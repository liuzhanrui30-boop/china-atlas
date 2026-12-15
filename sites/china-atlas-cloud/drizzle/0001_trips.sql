CREATE TABLE atlas_travelers (
  digest TEXT PRIMARY KEY NOT NULL,
  home TEXT UNIQUE NOT NULL,
  room TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  code TEXT,
  invitation TEXT UNIQUE,
  expires INTEGER
);
--> statement-breakpoint
CREATE INDEX atlas_membership ON atlas_travelers(room);
--> statement-breakpoint
CREATE TABLE atlas_limits (
  bucket TEXT PRIMARY KEY NOT NULL,
  period INTEGER NOT NULL,
  used INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX atlas_limit_period ON atlas_limits(period);
