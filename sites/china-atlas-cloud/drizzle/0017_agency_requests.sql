-- Keep requests in the support inbox, including its snapshot and deletion journal.
-- Only the digest of the random retry token is stored. Concurrent retries share one row.
CREATE UNIQUE INDEX atlas_agency_retry ON atlas_feedback(json_extract(message,'$.retry'))
  WHERE category='agency';
--> statement-breakpoint
CREATE INDEX atlas_agency_recent ON atlas_feedback(created DESC,id)
  WHERE category='agency';
