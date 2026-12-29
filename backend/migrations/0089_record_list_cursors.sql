DROP INDEX "idx_bible_verse_notes_verse_status";--> statement-breakpoint
DROP INDEX "idx_bible_verse_notes_created_at";--> statement-breakpoint
DROP INDEX "idx_sermon_audio_cleanup_status_updated";--> statement-breakpoint
DROP INDEX "idx_sermon_discussion_responses_guide";--> statement-breakpoint
DROP INDEX "idx_annual_statements_user";--> statement-breakpoint
DROP INDEX "idx_annual_statements_tax_year";--> statement-breakpoint
DROP INDEX "idx_giving_transactions_user";--> statement-breakpoint
DROP INDEX "idx_giving_transactions_given_at";--> statement-breakpoint
DROP INDEX "idx_payment_provider_events_received_at";--> statement-breakpoint
DROP INDEX "idx_media_assets_kind_created_at";--> statement-breakpoint
DROP INDEX "idx_media_object_cleanup_status_updated";--> statement-breakpoint
ALTER TABLE "bible_verse_notes" ALTER COLUMN "created_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "sermon_audio_cleanup_tasks" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "sermon_discussion_guides" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "sermon_discussion_responses" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "reading_plan_assignments" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "reading_plans" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "annual_statements" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "giving_transactions" ALTER COLUMN "given_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "payment_provider_events" ALTER COLUMN "received_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "media_assets" ALTER COLUMN "created_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "media_object_cleanup_tasks" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
CREATE INDEX "idx_reading_plan_assignments_updated_at" ON "reading_plan_assignments" USING btree ("updated_at","id");--> statement-breakpoint
CREATE INDEX "idx_reading_plan_assignments_plan_updated_at" ON "reading_plan_assignments" USING btree ("plan_id","updated_at","id");--> statement-breakpoint
CREATE INDEX "idx_bible_verse_notes_verse_status" ON "bible_verse_notes" USING btree ("verse_id","status","created_at","id");--> statement-breakpoint
CREATE INDEX "idx_bible_verse_notes_created_at" ON "bible_verse_notes" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "idx_sermon_audio_cleanup_status_updated" ON "sermon_audio_cleanup_tasks" USING btree ("status","updated_at","id");--> statement-breakpoint
CREATE INDEX "idx_sermon_discussion_responses_guide" ON "sermon_discussion_responses" USING btree ("guide_id","updated_at","id");--> statement-breakpoint
CREATE INDEX "idx_annual_statements_user" ON "annual_statements" USING btree ("user_id","updated_at","id");--> statement-breakpoint
CREATE INDEX "idx_annual_statements_tax_year" ON "annual_statements" USING btree ("tax_year","updated_at","id");--> statement-breakpoint
CREATE INDEX "idx_giving_transactions_user" ON "giving_transactions" USING btree ("user_id","given_at","id");--> statement-breakpoint
CREATE INDEX "idx_giving_transactions_given_at" ON "giving_transactions" USING btree ("given_at","id");--> statement-breakpoint
CREATE INDEX "idx_payment_provider_events_received_at" ON "payment_provider_events" USING btree ("received_at","id");--> statement-breakpoint
CREATE INDEX "idx_media_assets_kind_created_at" ON "media_assets" USING btree ("kind","created_at","id");--> statement-breakpoint
CREATE INDEX "idx_media_object_cleanup_status_updated" ON "media_object_cleanup_tasks" USING btree ("status","updated_at","id");