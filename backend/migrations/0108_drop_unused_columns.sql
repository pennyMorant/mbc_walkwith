ALTER TABLE "sermon_discussion_guide_translations" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "discipleship_assignments" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "discipleship_journeys" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "discipleship_stages" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "discipleship_task_progress" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "discipleship_tasks" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "sermon_discussion_guide_translations" CASCADE;--> statement-breakpoint
DROP TABLE "discipleship_assignments" CASCADE;--> statement-breakpoint
DROP TABLE "discipleship_journeys" CASCADE;--> statement-breakpoint
DROP TABLE "discipleship_stages" CASCADE;--> statement-breakpoint
DROP TABLE "discipleship_task_progress" CASCADE;--> statement-breakpoint
DROP TABLE "discipleship_tasks" CASCADE;--> statement-breakpoint
DROP INDEX "uq_sermon_discussion_guides_client_request";--> statement-breakpoint
DROP INDEX "idx_sermon_discussion_guides_sermon";--> statement-breakpoint
DROP INDEX "uq_sermon_discussion_guides_public_published";--> statement-breakpoint
DROP INDEX "idx_sermon_discussion_guides_status";--> statement-breakpoint
DROP INDEX "idx_sermon_discussion_guides_audience";--> statement-breakpoint
DROP INDEX "idx_newcomer_follow_ups_status";--> statement-breakpoint
CREATE UNIQUE INDEX "uq_sermon_discussion_guides_sermon" ON "sermon_discussion_guides" USING btree ("sermon_id");--> statement-breakpoint
ALTER TABLE "sermon_discussion_guides" DROP COLUMN "source_locale";--> statement-breakpoint
ALTER TABLE "sermon_discussion_guides" DROP COLUMN "title";--> statement-breakpoint
ALTER TABLE "sermon_discussion_guides" DROP COLUMN "summary";--> statement-breakpoint
ALTER TABLE "sermon_discussion_guides" DROP COLUMN "status";--> statement-breakpoint
ALTER TABLE "sermon_discussion_guides" DROP COLUMN "audience_type";--> statement-breakpoint
ALTER TABLE "sermon_discussion_guides" DROP COLUMN "audience_id";--> statement-breakpoint
ALTER TABLE "sermon_discussion_guides" DROP COLUMN "generated_metadata";--> statement-breakpoint
ALTER TABLE "sermon_discussion_guides" DROP COLUMN "client_request_id";--> statement-breakpoint
ALTER TABLE "sermon_discussion_guides" DROP COLUMN "client_request_hash";--> statement-breakpoint
ALTER TABLE "sermon_discussion_guides" DROP COLUMN "published_at";--> statement-breakpoint
ALTER TABLE "care_follow_ups" DROP COLUMN "status";--> statement-breakpoint
ALTER TABLE "care_follow_ups" DROP COLUMN "planned_at";--> statement-breakpoint
ALTER TABLE "care_follow_ups" DROP COLUMN "completed_at";--> statement-breakpoint
ALTER TABLE "newcomer_follow_ups" DROP COLUMN "status";--> statement-breakpoint
ALTER TABLE "newcomer_follow_ups" DROP COLUMN "planned_at";--> statement-breakpoint
ALTER TABLE "newcomer_follow_ups" DROP COLUMN "completed_at";--> statement-breakpoint
ALTER TABLE "newcomer_profiles" DROP COLUMN "conversion_status";--> statement-breakpoint
ALTER TABLE "reading_plan_assignments" DROP COLUMN "source_id";--> statement-breakpoint
ALTER TABLE "group_attendance_records" DROP COLUMN "note";