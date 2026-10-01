CREATE TYPE "public"."evaluation_part" AS ENUM('firm_experience', 'approach', 'personnel', 'other');--> statement-breakpoint
CREATE TYPE "public"."position_assessment" AS ENUM('scored', 'pass_fail');--> statement-breakpoint
ALTER TABLE "evaluation_criteria" ADD COLUMN "part" "evaluation_part";--> statement-breakpoint
ALTER TABLE "evaluation_criteria" ADD COLUMN "max_points" real;--> statement-breakpoint
ALTER TABLE "evaluation_criteria" ADD COLUMN "pass_threshold" real;--> statement-breakpoint
ALTER TABLE "evaluation_criteria" ADD COLUMN "evidence_required" text;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD COLUMN "minimum_qualifications" text;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD COLUMN "person_months" real;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD COLUMN "assessment" "position_assessment";--> statement-breakpoint
ALTER TABLE "evaluation_criteria" ADD CONSTRAINT "evaluation_criteria_points_non_negative" CHECK (("evaluation_criteria"."max_points" is null or "evaluation_criteria"."max_points" >= 0) and ("evaluation_criteria"."pass_threshold" is null or "evaluation_criteria"."pass_threshold" >= 0));--> statement-breakpoint
ALTER TABLE "expert_positions" ADD CONSTRAINT "expert_positions_person_months_range" CHECK ("expert_positions"."person_months" is null or "expert_positions"."person_months" >= 0);