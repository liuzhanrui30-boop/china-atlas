CREATE TABLE atlas_guides (
  id INTEGER PRIMARY KEY NOT NULL CHECK (id=1),
  version TEXT NOT NULL,
  payload TEXT NOT NULL
);
