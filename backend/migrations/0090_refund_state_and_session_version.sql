ALTER TABLE "admin_users" ADD COLUMN "session_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "giving_transactions" ADD COLUMN "refunds_read_at" timestamp with time zone;