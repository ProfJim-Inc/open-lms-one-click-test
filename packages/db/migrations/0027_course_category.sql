ALTER TABLE "courses" ADD COLUMN "category" text;--> statement-breakpoint
CREATE INDEX "courses_org_category" ON "courses" USING btree ("organisation_id",lower("category"));--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_category_length" CHECK (char_length("courses"."category") between 1 and 60);