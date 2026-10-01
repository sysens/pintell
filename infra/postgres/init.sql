-- Runs once, on first start of the local database volume.
-- Application extensions are created by the Drizzle migrations; Permify keeps its
-- own relationship store in a separate database.
CREATE DATABASE permify OWNER pintell;
