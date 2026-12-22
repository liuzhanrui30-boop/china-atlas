CREATE TABLE atlas_forecast_limit (
  provider TEXT PRIMARY KEY NOT NULL,
  window INTEGER NOT NULL,
  calls INTEGER NOT NULL
);
