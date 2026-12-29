ALTER TABLE "users" ADD COLUMN "client_request_id" uuid;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "client_request_hash" text;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_users_client_request" ON "users" USING btree ("client_request_id");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_client_request_check" CHECK (("users"."client_request_id" is null) = ("users"."client_request_hash" is null));