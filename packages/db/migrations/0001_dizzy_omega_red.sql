-- Hand-ordered so it runs on existing rows: add nullable, backfill, then tighten and constrain.
ALTER TABLE "enrolments" ADD COLUMN "organisation_id" uuid;--> statement-breakpoint
UPDATE "enrolments" SET "organisation_id" = "users"."organisation_id" FROM "users" WHERE "users"."id" = "enrolments"."user_id";--> statement-breakpoint
ALTER TABLE "enrolments" ALTER COLUMN "organisation_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_id_organisation_id_unique" UNIQUE("id","organisation_id");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_id_organisation_id_unique" UNIQUE("id","organisation_id");--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_user_organisation_fk" FOREIGN KEY ("user_id","organisation_id") REFERENCES "public"."users"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Fails if an existing enrolment already crosses organisations; such rows need a manual decision.
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_course_organisation_fk" FOREIGN KEY ("course_id","organisation_id") REFERENCES "public"."courses"("id","organisation_id") ON DELETE cascade ON UPDATE no action;