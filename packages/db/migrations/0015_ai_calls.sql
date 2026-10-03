CREATE TYPE "public"."ai_call_status" AS ENUM('ok', 'failed');--> statement-breakpoint
CREATE TYPE "public"."ai_feature" AS ENUM('extraction', 'chat', 'tor_letter', 'classification', 'search', 'other');--> statement-breakpoint
CREATE TABLE "ai_calls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"feature" "ai_feature" NOT NULL,
	"model" text NOT NULL,
	"status" "ai_call_status" NOT NULL,
	"failure" text,
	"detail" text,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"cache_read_tokens" integer DEFAULT 0 NOT NULL,
	"cache_write_tokens" integer DEFAULT 0 NOT NULL,
	"cost_usd" numeric(12, 6) DEFAULT '0' NOT NULL,
	"duration_ms" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_calls_failure_iff_failed" CHECK (("ai_calls"."status" = 'failed') = ("ai_calls"."failure" is not null)),
	CONSTRAINT "ai_calls_counts_non_negative" CHECK ("ai_calls"."input_tokens" >= 0 and "ai_calls"."output_tokens" >= 0 and "ai_calls"."duration_ms" >= 0)
);
--> statement-breakpoint
CREATE INDEX "ai_calls_created_at_idx" ON "ai_calls" USING btree ("created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "ai_calls_feature_created_at_idx" ON "ai_calls" USING btree ("feature","created_at" DESC NULLS FIRST);