CREATE TABLE "company_aliases" (
	"name_key" text PRIMARY KEY NOT NULL,
	"firm_key" text NOT NULL,
	"computed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "company_aliases_not_self" CHECK ("company_aliases"."name_key" <> "company_aliases"."firm_key")
);
--> statement-breakpoint
CREATE INDEX "company_aliases_firm_key_idx" ON "company_aliases" USING btree ("firm_key");