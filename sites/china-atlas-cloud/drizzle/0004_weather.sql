CREATE TABLE atlas_weather (
  city TEXT PRIMARY KEY NOT NULL,
  payload TEXT,
  updated INTEGER,
  expires INTEGER NOT NULL DEFAULT 0,
  modified TEXT,
  lease INTEGER NOT NULL DEFAULT 0
);
