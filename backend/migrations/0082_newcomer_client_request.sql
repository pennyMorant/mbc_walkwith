ALTER TABLE "newcomer_profiles" ADD COLUMN "client_request_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "newcomer_profiles" ADD COLUMN "client_request_hash" text NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_newcomer_profiles_client_request" ON "newcomer_profiles" USING btree ("client_request_id");