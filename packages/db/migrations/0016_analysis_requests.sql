CREATE TABLE "analysis_requests" (
	"organization_id" text NOT NULL,
	"notice_id" text NOT NULL,
	"requested_by_user_id" text,
	"charged" boolean DEFAULT false NOT NULL,
	"first_requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "analysis_requests_organization_id_notice_id_pk" PRIMARY KEY("organization_id","notice_id")
);
--> statement-breakpoint
ALTER TABLE "analysis_requests" ADD CONSTRAINT "analysis_requests_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analysis_requests" ADD CONSTRAINT "analysis_requests_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analysis_requests" ADD CONSTRAINT "analysis_requests_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "analysis_requests_notice_idx" ON "analysis_requests" USING btree ("notice_id");--> statement-breakpoint
CREATE INDEX "analysis_requests_organization_day_idx" ON "analysis_requests" USING btree ("organization_id","first_requested_at");