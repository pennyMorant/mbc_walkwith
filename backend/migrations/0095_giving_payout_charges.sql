CREATE TABLE "giving_payout_charges" (
	"provider" text NOT NULL,
	"provider_charge_id" text NOT NULL,
	"payout_id" text NOT NULL,
	"payout_failed" boolean DEFAULT false NOT NULL,
	CONSTRAINT "giving_payout_charges_pk" PRIMARY KEY("provider","provider_charge_id")
);
--> statement-breakpoint
ALTER TABLE "giving_transactions" ADD COLUMN "disputes_read_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "idx_giving_payout_charges_payout" ON "giving_payout_charges" USING btree ("provider","payout_id");