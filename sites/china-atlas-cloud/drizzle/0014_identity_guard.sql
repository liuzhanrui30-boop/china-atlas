-- One service-wide verifier. No addresses, provider IDs or account links.
CREATE TABLE atlas_identity_guard (
  id INTEGER PRIMARY KEY CHECK (id=1),
  verifier TEXT NOT NULL CHECK (typeof(verifier)='text' AND length(verifier)=64 AND verifier NOT GLOB '*[^0-9a-f]*')
);
