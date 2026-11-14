ALTER TABLE "expert_positions" ADD COLUMN "code" text;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD COLUMN "staff_group" text;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD COLUMN "is_key_expert" boolean;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD COLUMN "expert_origin" text;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD COLUMN "is_team_leader" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD COLUMN "max_points" real;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD COLUMN "education" text;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD COLUMN "general_experience_years" smallint;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD COLUMN "specific_experience_years" smallint;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD COLUMN "specific_experience" text;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD COLUMN "similar_assignments" smallint;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD COLUMN "similar_assignment_years" real;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD COLUMN "language_requirements" text;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD CONSTRAINT "expert_positions_expert_origin" CHECK ("expert_positions"."expert_origin" is null or "expert_positions"."expert_origin" in ('international', 'national'));--> statement-breakpoint
ALTER TABLE "expert_positions" ADD CONSTRAINT "expert_positions_profile_positive" CHECK (("expert_positions"."max_points" is null or "expert_positions"."max_points" > 0) and ("expert_positions"."general_experience_years" is null or "expert_positions"."general_experience_years" >= 1) and ("expert_positions"."specific_experience_years" is null or "expert_positions"."specific_experience_years" >= 1) and ("expert_positions"."similar_assignments" is null or "expert_positions"."similar_assignments" >= 1) and ("expert_positions"."similar_assignment_years" is null or "expert_positions"."similar_assignment_years" > 0));