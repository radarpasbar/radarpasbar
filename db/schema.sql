-- Skema database Radar Pasbar (Cloudflare D1 / SQLite). Aman dijalankan berulang.
CREATE TABLE IF NOT EXISTS entries (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  kat          TEXT NOT NULL,
  judul        TEXT NOT NULL,
  kec          TEXT NOT NULL,
  wilayah      TEXT NOT NULL DEFAULT '',
  alamat       TEXT NOT NULL DEFAULT '',
  waktu        TEXT NOT NULL DEFAULT '',
  harga        TEXT NOT NULL DEFAULT '',
  kontak       TEXT NOT NULL DEFAULT '',
  info         TEXT NOT NULL DEFAULT '',
  desk         TEXT NOT NULL DEFAULT '',
  ig_type      TEXT NOT NULL DEFAULT '',
  ig_id        TEXT NOT NULL DEFAULT '',
  thumb        TEXT NOT NULL DEFAULT '',
  tgl          TEXT NOT NULL DEFAULT '',
  berakhir     INTEGER NOT NULL DEFAULT 0,
  expires_at   INTEGER,
  status       TEXT NOT NULL DEFAULT 'terbit',   -- terbit | menunggu | revisi | ditolak
  catatan      TEXT NOT NULL DEFAULT '',
  ticket       TEXT,
  sumber       TEXT NOT NULL DEFAULT 'admin',    -- seed | admin | kiriman
  created_at   INTEGER NOT NULL,
  published_at INTEGER,
  updated_at   INTEGER,
  caption      TEXT NOT NULL DEFAULT '',         -- caption Instagram utuh
  ig_media_id  TEXT NOT NULL DEFAULT '',
  ig_kind      TEXT NOT NULL DEFAULT ''          -- VIDEO | IMAGE | CAROUSEL_ALBUM
);
CREATE TABLE IF NOT EXISTS settings (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_entries_list ON entries(status, kat, kec, published_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_entries_ticket ON entries(ticket) WHERE ticket IS NOT NULL;

CREATE TABLE IF NOT EXISTS images (
  id         TEXT PRIMARY KEY,
  mime       TEXT NOT NULL,
  data_b64   TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS stats (
  entry_id INTEGER NOT NULL,
  day      TEXT NOT NULL,
  views    INTEGER NOT NULL DEFAULT 0,
  wa       INTEGER NOT NULL DEFAULT 0,
  ig       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (entry_id, day)
);

CREATE TABLE IF NOT EXISTS rl (
  k TEXT NOT NULL,
  b INTEGER NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  t INTEGER NOT NULL,
  PRIMARY KEY (k, b)
);
