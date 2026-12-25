DROP INDEX "idx_prayer_requests_author";--> statement-breakpoint
DROP INDEX "idx_prayer_requests_status";--> statement-breakpoint
DROP INDEX "idx_prayer_requests_created_at";--> statement-breakpoint
DROP INDEX "idx_course_enrollments_course";--> statement-breakpoint
DROP INDEX "idx_care_requests_user";--> statement-breakpoint
DROP INDEX "idx_group_applications_group";--> statement-breakpoint
DROP INDEX "idx_serving_check_ins_user";--> statement-breakpoint
DROP INDEX "idx_discipleship_assignments_user";--> statement-breakpoint
DROP INDEX "idx_group_attendance_records_group_meeting";--> statement-breakpoint
DROP INDEX "idx_serving_assignments_user";--> statement-breakpoint
DROP INDEX "idx_serving_availability_user_time";--> statement-breakpoint
ALTER TABLE "prayer_requests" ALTER COLUMN "created_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "course_enrollments" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "courses" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "care_requests" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "newcomer_profiles" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "group_applications" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "group_attendance_records" ALTER COLUMN "meeting_date" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "group_material_assignments" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "group_memberships" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "ministry_groups" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "serving_assignments" ALTER COLUMN "starts_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "serving_availability_records" ALTER COLUMN "starts_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "serving_check_ins" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "discipleship_assignments" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "discipleship_journeys" ALTER COLUMN "updated_at" SET DATA TYPE timestamp (3) with time zone;--> statement-breakpoint
CREATE INDEX "idx_prayer_requests_author_created" ON "prayer_requests" USING btree ("author_user_id","created_at","id");--> statement-breakpoint
CREATE INDEX "idx_prayer_requests_status_created" ON "prayer_requests" USING btree ("status","created_at","id");--> statement-breakpoint
CREATE INDEX "idx_prayer_requests_created" ON "prayer_requests" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "idx_course_enrollments_course_updated" ON "course_enrollments" USING btree ("course_id","updated_at","id");--> statement-breakpoint
CREATE INDEX "idx_care_requests_updated" ON "care_requests" USING btree ("updated_at","id");--> statement-breakpoint
CREATE INDEX "idx_care_requests_user_updated" ON "care_requests" USING btree ("user_id","updated_at","id");--> statement-breakpoint
CREATE INDEX "idx_newcomer_profiles_updated" ON "newcomer_profiles" USING btree ("updated_at","id");--> statement-breakpoint
CREATE INDEX "idx_group_applications_group_updated" ON "group_applications" USING btree ("group_id","updated_at","id");--> statement-breakpoint
CREATE INDEX "idx_users_updated" ON "users" USING btree ("updated_at","id");--> statement-breakpoint
CREATE INDEX "idx_serving_assignments_starts" ON "serving_assignments" USING btree ("starts_at","id");--> statement-breakpoint
CREATE INDEX "idx_serving_availability_starts" ON "serving_availability_records" USING btree ("starts_at","id");--> statement-breakpoint
CREATE INDEX "idx_serving_check_ins_updated" ON "serving_check_ins" USING btree ("updated_at","id");--> statement-breakpoint
CREATE INDEX "idx_serving_check_ins_user_updated" ON "serving_check_ins" USING btree ("user_id","updated_at","id");--> statement-breakpoint
CREATE INDEX "idx_discipleship_assignments_updated" ON "discipleship_assignments" USING btree ("updated_at","id");--> statement-breakpoint
CREATE INDEX "idx_discipleship_assignments_user_updated" ON "discipleship_assignments" USING btree ("user_id","updated_at","id");--> statement-breakpoint
CREATE INDEX "idx_group_attendance_records_group_meeting" ON "group_attendance_records" USING btree ("group_id","meeting_date","id");--> statement-breakpoint
CREATE INDEX "idx_serving_assignments_user" ON "serving_assignments" USING btree ("user_id","starts_at","id");--> statement-breakpoint
CREATE INDEX "idx_serving_availability_user_time" ON "serving_availability_records" USING btree ("user_id","starts_at","id");