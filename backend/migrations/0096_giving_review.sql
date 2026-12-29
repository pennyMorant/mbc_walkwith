ALTER TABLE "giving_transactions" ADD COLUMN "review_key" text;--> statement-breakpoint
ALTER TABLE "giving_transactions" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "giving_transactions" ADD COLUMN "reviewed_by_name" text;