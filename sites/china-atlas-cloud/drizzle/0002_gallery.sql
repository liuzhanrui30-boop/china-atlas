ALTER TABLE media ADD COLUMN public_tag TEXT;
--> statement-breakpoint
CREATE INDEX media_public ON media (public_tag,created);
