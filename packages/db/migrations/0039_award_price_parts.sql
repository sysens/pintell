ALTER TABLE "award_bidders" ADD COLUMN "price_parts" jsonb;--> statement-breakpoint
ALTER TABLE "contract_awards" ADD COLUMN "price_parts" jsonb;