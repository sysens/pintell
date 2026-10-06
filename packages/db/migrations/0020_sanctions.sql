CREATE TABLE "sanctions_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" text NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"aliases" text[] DEFAULT '{}'::text[] NOT NULL,
	"entity_kind" text,
	"nationality" text,
	"country" text,
	"sanctioned_by" text,
	"practice" text,
	"from_date" date,
	"until_date" date,
	"fetched_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sanctions_screenings" (
	"organization_id" text PRIMARY KEY NOT NULL,
	"result" text NOT NULL,
	"matches" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sources" text[] DEFAULT '{}'::text[] NOT NULL,
	"names" text[] DEFAULT '{}'::text[] NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	CONSTRAINT "sanctions_screenings_result" CHECK ("sanctions_screenings"."result" in ('no_match', 'possible_match'))
);
--> statement-breakpoint
ALTER TABLE "sanctions_screenings" ADD CONSTRAINT "sanctions_screenings_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sanctions_entries_source_idx" ON "sanctions_entries" USING btree ("source");