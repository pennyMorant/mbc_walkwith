ALTER TABLE "care_requests" ADD COLUMN "client_request_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "care_requests" ADD COLUMN "client_request_hash" text NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_care_requests_client_request" ON "care_requests" USING btree ("user_id","client_request_id");