CREATE TABLE IF NOT EXISTS outfits (
  code TEXT PRIMARY KEY,
  digest TEXT NOT NULL UNIQUE,
  token TEXT NOT NULL,
  bucket INTEGER,
  source TEXT
);
CREATE INDEX IF NOT EXISTS outfit_quota ON outfits(bucket, source) WHERE bucket IS NOT NULL;
