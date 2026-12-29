ALTER TABLE "annual_statements" ADD COLUMN "client_request_id" uuid;--> statement-breakpoint
ALTER TABLE "annual_statements" ADD COLUMN "client_request_hash" text;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_annual_statements_client_request" ON "annual_statements" USING btree ("client_request_id");--> statement-breakpoint
ALTER TABLE "annual_statements" ADD CONSTRAINT "annual_statements_client_request_check" CHECK (("annual_statements"."client_request_id" is null) = ("annual_statements"."client_request_hash" is null));