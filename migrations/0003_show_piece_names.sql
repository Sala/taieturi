ALTER TABLE settings ADD COLUMN show_piece_names INTEGER NOT NULL DEFAULT 0 CHECK (show_piece_names IN (0, 1));
