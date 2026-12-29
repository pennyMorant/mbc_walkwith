CREATE TABLE "worship_schedule" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"weekday" integer NOT NULL,
	"start_time" text NOT NULL,
	"duration_minutes" integer NOT NULL,
	"channel_url" text,
	"is_shown" boolean DEFAULT true NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "worship_schedule_single_row_check" CHECK ("worship_schedule"."id" = 1),
	CONSTRAINT "worship_schedule_weekday_check" CHECK ("worship_schedule"."weekday" between 0 and 6)
);
--> statement-breakpoint
CREATE TABLE "worship_services" (
	"date" date PRIMARY KEY NOT NULL,
	"youtube_video_id" text,
	"revision" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
