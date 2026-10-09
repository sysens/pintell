CREATE TABLE "public_spend_holds" (
	"id" uuid PRIMARY KEY NOT NULL,
	"feature" "ai_feature" NOT NULL,
	"amount_usd" numeric(12, 6) NOT NULL,
	"held_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "public_spend_holds_amount_positive" CHECK ("public_spend_holds"."amount_usd" > 0)
);
--> statement-breakpoint
CREATE INDEX "public_spend_holds_held_at_idx" ON "public_spend_holds" USING btree ("held_at");