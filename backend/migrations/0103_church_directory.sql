CREATE TABLE "church_directory_households" (
	"id" uuid PRIMARY KEY NOT NULL,
	"city" text DEFAULT '' NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "church_directory_imports" (
	"id" uuid PRIMARY KEY NOT NULL,
	"request_hash" text NOT NULL,
	"household_count" integer NOT NULL,
	"person_count" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "church_directory_people" (
	"id" uuid PRIMARY KEY NOT NULL,
	"household_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"name_zh" text DEFAULT '' NOT NULL,
	"name_en" text DEFAULT '' NOT NULL,
	"is_child" boolean DEFAULT false NOT NULL,
	"is_shown" boolean DEFAULT false NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"shows_phone" boolean DEFAULT true NOT NULL,
	"shows_email" boolean DEFAULT true NOT NULL,
	"hides_phone" boolean DEFAULT false NOT NULL,
	"hides_email" boolean DEFAULT false NOT NULL,
	"linked_user_id" uuid,
	CONSTRAINT "church_directory_people_name_check" CHECK ("church_directory_people"."name_zh" <> '' or "church_directory_people"."name_en" <> ''),
	CONSTRAINT "church_directory_people_child_check" CHECK (not "church_directory_people"."is_child" or ("church_directory_people"."phone" = '' and "church_directory_people"."email" = '' and "church_directory_people"."linked_user_id" is null))
);
--> statement-breakpoint
CREATE TABLE "church_directory_photos" (
	"id" uuid PRIMARY KEY NOT NULL,
	"household_id" uuid NOT NULL,
	"person_id" uuid,
	"storage_key" text NOT NULL,
	"mime_type" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "church_directory_people" ADD CONSTRAINT "church_directory_people_household_id_church_directory_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."church_directory_households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "church_directory_people" ADD CONSTRAINT "church_directory_people_linked_user_id_users_id_fk" FOREIGN KEY ("linked_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "church_directory_photos" ADD CONSTRAINT "church_directory_photos_household_id_church_directory_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."church_directory_households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "church_directory_photos" ADD CONSTRAINT "church_directory_photos_person_id_church_directory_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."church_directory_people"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_church_directory_people_household" ON "church_directory_people" USING btree ("household_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_church_directory_people_linked_user" ON "church_directory_people" USING btree ("linked_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_church_directory_photos_storage_key" ON "church_directory_photos" USING btree ("storage_key");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_church_directory_photos_family" ON "church_directory_photos" USING btree ("household_id") WHERE "church_directory_photos"."person_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_church_directory_photos_person" ON "church_directory_photos" USING btree ("person_id");