ALTER TABLE "event_registrations" ADD COLUMN "client_request_id" uuid;--> statement-breakpoint
ALTER TABLE "event_registrations" ADD COLUMN "client_request_hash" text;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_event_registrations_client_request" ON "event_registrations" USING btree ("life_post_id","client_request_id");--> statement-breakpoint
ALTER TABLE "event_registrations" ADD CONSTRAINT "event_registrations_client_request_check" CHECK (("event_registrations"."client_request_id" is null) = ("event_registrations"."client_request_hash" is null));