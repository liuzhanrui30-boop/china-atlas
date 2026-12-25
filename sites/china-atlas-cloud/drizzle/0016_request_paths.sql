-- Derived counters are rebuilt by the source row triggers on restore.
-- The one initial scan is part of migration, never an HTTP request.
CREATE TABLE atlas_overview AS SELECT 1 AS id, COUNT(*) AS accounts,
  COUNT(code) AS routes, COALESCE(SUM(room<>home),0) AS companions,
  (SELECT COUNT(*) FROM inbox) AS inbox_count FROM atlas_travelers;
--> statement-breakpoint
CREATE UNIQUE INDEX atlas_overview_id ON atlas_overview(id);
--> statement-breakpoint
CREATE TRIGGER atlas_overview_add AFTER INSERT ON atlas_travelers BEGIN
  UPDATE atlas_overview SET accounts=accounts+1, routes=routes+(NEW.code IS NOT NULL),
    companions=companions+(NEW.room<>NEW.home) WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER atlas_overview_remove AFTER DELETE ON atlas_travelers BEGIN
  UPDATE atlas_overview SET accounts=accounts-1, routes=routes-(OLD.code IS NOT NULL),
    companions=companions-(OLD.room<>OLD.home) WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER atlas_overview_edit AFTER UPDATE OF code,room,home ON atlas_travelers
WHEN (NEW.code IS NULL)<>(OLD.code IS NULL) OR (NEW.room<>NEW.home)<>(OLD.room<>OLD.home) BEGIN
  UPDATE atlas_overview SET routes=routes+(NEW.code IS NOT NULL)-(OLD.code IS NOT NULL),
    companions=companions+(NEW.room<>NEW.home)-(OLD.room<>OLD.home) WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER atlas_inbox_add AFTER INSERT ON inbox BEGIN
  UPDATE atlas_overview SET inbox_count=inbox_count+1 WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER atlas_inbox_remove AFTER DELETE ON inbox BEGIN
  UPDATE atlas_overview SET inbox_count=inbox_count-1 WHERE id=1;
END;
--> statement-breakpoint
CREATE INDEX atlas_limit_expiry ON atlas_limits(period,bucket);
--> statement-breakpoint
CREATE INDEX atlas_live_members ON atlas_entitlements(member_until,verified_at,state,home,store,purchase_id);
--> statement-breakpoint
CREATE INDEX atlas_feedback_recent ON atlas_feedback(created DESC,id);
--> statement-breakpoint
CREATE INDEX atlas_media_recent ON media(created DESC);
--> statement-breakpoint
CREATE INDEX atlas_gallery_recent ON media(created DESC) WHERE public_tag>'';
--> statement-breakpoint
CREATE INDEX atlas_backup_account_expiry ON atlas_backup_items(account,updated) WHERE deleted=1;
