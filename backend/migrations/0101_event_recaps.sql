CREATE TABLE "event_recap_photos" (
	"event_recap_id" uuid NOT NULL,
	"media_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"caption" text DEFAULT '' NOT NULL,
	CONSTRAINT "event_recap_photos_event_recap_id_media_id_pk" PRIMARY KEY("event_recap_id","media_id")
);
--> statement-breakpoint
CREATE TABLE "event_recaps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"life_post_id" uuid NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"text_version" integer DEFAULT 1 NOT NULL,
	"source_locale" text NOT NULL,
	"body" text NOT NULL,
	"video_url" text,
	"album_url" text,
	"cover_media_id" uuid,
	"status" text DEFAULT 'draft' NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_recaps_published_check" CHECK (("event_recaps"."status" = 'published') = ("event_recaps"."published_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "event_recap_translations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"locale" text NOT NULL,
	"source_version" integer NOT NULL,
	"source" text NOT NULL,
	"fields" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"provider" text,
	"model" text,
	"input_tokens" integer,
	"output_tokens" integer,
	"generated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"event_recap_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "event_recap_photos" ADD CONSTRAINT "event_recap_photos_event_recap_id_event_recaps_id_fk" FOREIGN KEY ("event_recap_id") REFERENCES "public"."event_recaps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_recap_photos" ADD CONSTRAINT "event_recap_photos_media_id_media_assets_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_recaps" ADD CONSTRAINT "event_recaps_life_post_id_public_posts_id_fk" FOREIGN KEY ("life_post_id") REFERENCES "public"."public_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_recaps" ADD CONSTRAINT "event_recaps_cover_media_id_media_assets_id_fk" FOREIGN KEY ("cover_media_id") REFERENCES "public"."media_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_recap_translations" ADD CONSTRAINT "event_recap_translations_event_recap_id_event_recaps_id_fk" FOREIGN KEY ("event_recap_id") REFERENCES "public"."event_recaps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_event_recap_photos_media" ON "event_recap_photos" USING btree ("media_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_event_recaps_life_post" ON "event_recaps" USING btree ("life_post_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_event_recap_translations_resource_locale" ON "event_recap_translations" USING btree ("event_recap_id","locale");