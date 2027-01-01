ALTER TABLE settings ADD COLUMN length_unit TEXT NOT NULL DEFAULT 'mm' CHECK (length_unit IN ('mm', 'cm', 'm'));
