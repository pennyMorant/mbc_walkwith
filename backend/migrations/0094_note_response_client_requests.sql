ALTER TABLE "bible_verse_notes" ADD COLUMN "client_request_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "bible_verse_notes" ADD COLUMN "client_request_hash" text NOT NULL;--> statement-breakpoint
ALTER TABLE "sermon_discussion_responses" ADD COLUMN "client_request_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "sermon_discussion_responses" ADD COLUMN "client_request_hash" text NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_sermon_discussion_responses_client_request" ON "sermon_discussion_responses" USING btree ("user_type","user_id","client_request_id");--> statement-breakpoint
ALTER TABLE "bible_verse_notes" ADD CONSTRAINT "uq_bible_verse_notes_client_request" UNIQUE NULLS NOT DISTINCT("member_user_id","external_user_id","client_request_id");