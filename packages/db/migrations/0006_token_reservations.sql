CREATE TABLE "token_reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text NOT NULL,
	"period" char(7) NOT NULL,
	"tokens" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "token_reservations_period_format" CHECK ("token_reservations"."period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "token_reservations_tokens_positive" CHECK ("token_reservations"."tokens" > 0)
);
--> statement-breakpoint
ALTER TABLE "token_reservations" ADD CONSTRAINT "token_reservations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "token_reservations_created_idx" ON "token_reservations" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "token_reservations_usage_idx" ON "token_reservations" USING btree ("organization_id","period");