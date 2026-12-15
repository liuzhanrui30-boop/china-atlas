CREATE TABLE inbox (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL,
  details TEXT NOT NULL,
  email TEXT NOT NULL,
  route TEXT NOT NULL,
  submitted TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX inbox_submitted ON inbox (submitted);
--> statement-breakpoint
CREATE TABLE media (
  id TEXT PRIMARY KEY NOT NULL,
  city TEXT NOT NULL,
  author TEXT NOT NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  mime TEXT NOT NULL,
  created TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE translation_limit (
  period TEXT PRIMARY KEY NOT NULL,
  used INTEGER NOT NULL
);
