-- The program no longer writes these; the release after it drops them.
ALTER TABLE "sermon_discussion_guides" ALTER COLUMN "title" SET DEFAULT '';--> statement-breakpoint
ALTER TABLE "sermon_discussion_guides" ALTER COLUMN "client_request_id" SET DEFAULT gen_random_uuid();--> statement-breakpoint
ALTER TABLE "sermon_discussion_guides" ALTER COLUMN "client_request_hash" SET DEFAULT '';
