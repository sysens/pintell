ALTER TABLE "experts" DROP CONSTRAINT IF EXISTS "experts_identity_key_key";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "experts_identity_key_idx" ON "experts" USING btree ("identity_key");