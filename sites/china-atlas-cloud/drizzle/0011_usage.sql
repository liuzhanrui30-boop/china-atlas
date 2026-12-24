-- A slot is private to an account or a daily installation digest. Successful
-- slots last for the admission day. Abandoned slots expire independently.
CREATE TABLE atlas_translation_slots (
  id TEXT PRIMARY KEY NOT NULL,
  subject TEXT NOT NULL,
  feature TEXT NOT NULL,
  period INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX atlas_translation_subject ON atlas_translation_slots(subject,feature,period);
--> statement-breakpoint
CREATE INDEX atlas_translation_expiry ON atlas_translation_slots(expires);
--> statement-breakpoint
-- No subject, credential, address, content or personal slot ID in billing.
-- A NULL reserve means the call had no configured tariff.
CREATE TABLE atlas_spend_holds (
  id TEXT PRIMARY KEY NOT NULL,
  period INTEGER NOT NULL,
  feature TEXT NOT NULL,
  reserved_nano INTEGER
);
--> statement-breakpoint
CREATE INDEX atlas_spend_period ON atlas_spend_holds(period);
--> statement-breakpoint
CREATE TABLE atlas_usage (
  period INTEGER NOT NULL,
  feature TEXT NOT NULL,
  calls INTEGER NOT NULL,
  prompt INTEGER NOT NULL,
  cached INTEGER NOT NULL,
  completion INTEGER NOT NULL,
  cost_nano INTEGER NOT NULL,
  unpriced INTEGER NOT NULL,
  unreported INTEGER NOT NULL,
  uncertain_nano INTEGER NOT NULL,
  PRIMARY KEY(period,feature)
);
--> statement-breakpoint
CREATE TABLE atlas_budget_alerts (
  month TEXT NOT NULL,
  level INTEGER NOT NULL,
  lease INTEGER NOT NULL,
  PRIMARY KEY(month,level)
);
