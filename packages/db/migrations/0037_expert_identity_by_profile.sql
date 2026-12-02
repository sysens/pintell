ALTER TABLE "experts" DROP CONSTRAINT "experts_identity_key_key";--> statement-breakpoint
CREATE INDEX "experts_identity_key_idx" ON "experts" USING btree ("identity_key");