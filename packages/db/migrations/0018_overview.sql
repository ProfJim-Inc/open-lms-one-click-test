CREATE TABLE "learner_activity" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"last_active_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "learner_activity" ADD CONSTRAINT "learner_activity_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner_activity" ADD CONSTRAINT "learner_activity_user_organisation_fk" FOREIGN KEY ("user_id","organisation_id") REFERENCES "public"."users"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Hand-written: people who learned before this migration, as their attempts last show it.
INSERT INTO "learner_activity" ("user_id", "organisation_id", "last_active_at")
SELECT e."user_id", e."organisation_id", max(a."last_activity_at")
FROM "attempts" a JOIN "enrolments" e ON e."id" = a."enrolment_id"
GROUP BY e."user_id", e."organisation_id";--> statement-breakpoint
CREATE INDEX "learner_activity_org_last_active" ON "learner_activity" USING btree ("organisation_id","last_active_at","user_id");--> statement-breakpoint
CREATE INDEX "enrolments_org_enrolled" ON "enrolments" USING btree ("organisation_id","created_at","user_id");--> statement-breakpoint
CREATE INDEX "enrolments_org_completed" ON "enrolments" USING btree ("organisation_id","completed_at","user_id") WHERE "enrolments"."completed_at" is not null;--> statement-breakpoint
CREATE INDEX "enrolments_org_standing" ON "enrolments" USING btree ("organisation_id","course_id","user_id","completed_at") WHERE "enrolments"."removed_at" is null;