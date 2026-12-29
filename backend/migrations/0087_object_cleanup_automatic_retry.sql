ALTER TABLE "sermon_audio_cleanup_tasks" ADD COLUMN "next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "sermon_audio_cleanup_tasks" ADD COLUMN "claimed_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "media_object_cleanup_tasks" ADD COLUMN "next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "media_object_cleanup_tasks" ADD COLUMN "claimed_until" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "idx_sermon_audio_cleanup_open_next_attempt" ON "sermon_audio_cleanup_tasks" USING btree ("next_attempt_at") WHERE "sermon_audio_cleanup_tasks"."status" <> 'succeeded';--> statement-breakpoint
CREATE INDEX "idx_media_object_cleanup_open_next_attempt" ON "media_object_cleanup_tasks" USING btree ("next_attempt_at") WHERE "media_object_cleanup_tasks"."status" <> 'succeeded';