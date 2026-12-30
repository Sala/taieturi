CREATE TABLE settings (
  email TEXT PRIMARY KEY,
  panel_width_mm INTEGER NOT NULL,
  panel_height_mm INTEGER NOT NULL,
  blade_thickness_mm REAL NOT NULL,
  leftover_texture TEXT NOT NULL CHECK (leftover_texture IN ('diagonal', 'dots')),
  updated_at TEXT NOT NULL
);

CREATE TABLE cut_history (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  title TEXT NOT NULL,
  payload TEXT NOT NULL
);

CREATE INDEX idx_cut_history_email_created
  ON cut_history (email, created_at DESC);
