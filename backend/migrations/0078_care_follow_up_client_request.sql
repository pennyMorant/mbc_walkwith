ALTER TABLE "care_follow_ups" ADD COLUMN "client_request_id" uuid;--> statement-breakpoint
ALTER TABLE "care_follow_ups" ADD COLUMN "client_request_hash" text;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_care_follow_ups_client_request" ON "care_follow_ups" USING btree ("care_request_id","client_request_id");--> statement-breakpoint
ALTER TABLE "care_follow_ups" ADD CONSTRAINT "care_follow_ups_client_request_check" CHECK (("care_follow_ups"."client_request_id" is null) = ("care_follow_ups"."client_request_hash" is null));