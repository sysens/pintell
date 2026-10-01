-- Extensions the schema depends on. Runs before the first table exists:
-- vector (chunks.embedding, answer_cache.embedding and their HNSW indexes),
-- pg_trgm (gin_trgm_ops on titles, terms and expert names) and unaccent
-- (accent-insensitive text matching in queries).
CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS unaccent;
