CREATE TABLE "jv_partners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"country" text,
	"relationship" text NOT NULL,
	"capability" jsonb DEFAULT '{"scalars":{},"collections":{}}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jv_partners_relationship" CHECK ("jv_partners"."relationship" in ('past_jv', 'prospective', 'subconsultant'))
);
--> statement-breakpoint
ALTER TABLE "jv_partners" ADD CONSTRAINT "jv_partners_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "jv_partners_organization_idx" ON "jv_partners" USING btree ("organization_id","name");