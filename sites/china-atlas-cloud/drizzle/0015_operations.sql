-- Anonymous UTC totals. Installation and event digests expire at the day boundary.
CREATE TABLE atlas_daily (
  day INTEGER PRIMARY KEY, active INTEGER NOT NULL DEFAULT 0, accounts INTEGER NOT NULL DEFAULT 0,
  trips INTEGER NOT NULL DEFAULT 0, questions INTEGER NOT NULL DEFAULT 0, limits INTEGER NOT NULL DEFAULT 0,
  members INTEGER, errors INTEGER NOT NULL DEFAULT 0, failures INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE atlas_events (
  day INTEGER NOT NULL, digest TEXT NOT NULL, PRIMARY KEY(day,digest)
);
--> statement-breakpoint
CREATE TABLE atlas_faults (
  day INTEGER NOT NULL, version TEXT NOT NULL, platform TEXT NOT NULL, screen TEXT NOT NULL,
  kind TEXT NOT NULL, route TEXT NOT NULL, frames TEXT NOT NULL, hits INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(day,version,platform,screen,kind,route,frames)
);
--> statement-breakpoint
CREATE TABLE atlas_latency (
  day INTEGER NOT NULL, route TEXT NOT NULL, ms INTEGER NOT NULL, hits INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(day,route,ms)
);
