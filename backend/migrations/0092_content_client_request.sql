ALTER TABLE "sermon_discussion_guides" ADD COLUMN "client_request_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "sermon_discussion_guides" ADD COLUMN "client_request_hash" text NOT NULL;--> statement-breakpoint
ALTER TABLE "public_posts" ADD COLUMN "client_request_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "public_posts" ADD COLUMN "client_request_hash" text NOT NULL;--> statement-breakpoint
ALTER TABLE "reading_plans" ADD COLUMN "client_request_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "reading_plans" ADD COLUMN "client_request_hash" text NOT NULL;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "client_request_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "client_request_hash" text NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_sermon_discussion_guides_client_request" ON "sermon_discussion_guides" USING btree ("client_request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_public_posts_client_request" ON "public_posts" USING btree ("client_request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_reading_plans_client_request" ON "reading_plans" USING btree ("client_request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_media_assets_client_request" ON "media_assets" USING btree ("client_request_id");