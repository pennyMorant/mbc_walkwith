ALTER TABLE "prayer_requests" ADD COLUMN "client_request_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "prayer_requests" ADD COLUMN "client_request_hash" text NOT NULL;--> statement-breakpoint
ALTER TABLE "prayer_requests" ADD CONSTRAINT "uq_prayer_requests_client_request" UNIQUE NULLS NOT DISTINCT("author_user_id","client_request_id");