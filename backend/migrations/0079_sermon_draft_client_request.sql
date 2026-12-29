ALTER TABLE "sermons" ADD COLUMN "client_request_id" uuid;--> statement-breakpoint
ALTER TABLE "sermons" ADD COLUMN "client_request_hash" text;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_sermons_client_request" ON "sermons" USING btree ("client_request_id");--> statement-breakpoint
ALTER TABLE "sermons" ADD CONSTRAINT "sermons_client_request_check" CHECK (("sermons"."client_request_id" is null) = ("sermons"."client_request_hash" is null));