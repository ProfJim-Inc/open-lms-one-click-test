CREATE TABLE "job_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_roles_id_organisation_id_unique" UNIQUE("id","organisation_id")
);
--> statement-breakpoint
CREATE TABLE "role_skill_targets" (
	"organisation_id" uuid NOT NULL,
	"job_role_id" uuid NOT NULL,
	"skill_id" uuid NOT NULL,
	"target_level" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "role_skill_targets_pk" PRIMARY KEY("job_role_id","skill_id"),
	CONSTRAINT "role_skill_targets_target_level_range" CHECK ("role_skill_targets"."target_level" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "skills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "skills_id_organisation_id_unique" UNIQUE("id","organisation_id")
);
--> statement-breakpoint
CREATE TABLE "learner_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"job_role_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learner_skill_levels" (
	"organisation_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"skill_id" uuid NOT NULL,
	"level" smallint NOT NULL,
	"source" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learner_skill_levels_pk" PRIMARY KEY("user_id","skill_id"),
	CONSTRAINT "learner_skill_levels_level_range" CHECK ("learner_skill_levels"."level" between 1 and 5),
	CONSTRAINT "learner_skill_levels_source_known" CHECK ("learner_skill_levels"."source" in ('assessment', 'coach', 'roleplay', 'manual'))
);
--> statement-breakpoint
ALTER TABLE "job_roles" ADD CONSTRAINT "job_roles_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_skill_targets" ADD CONSTRAINT "role_skill_targets_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_skill_targets" ADD CONSTRAINT "role_skill_targets_job_role_organisation_fk" FOREIGN KEY ("job_role_id","organisation_id") REFERENCES "public"."job_roles"("id","organisation_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_skill_targets" ADD CONSTRAINT "role_skill_targets_skill_organisation_fk" FOREIGN KEY ("skill_id","organisation_id") REFERENCES "public"."skills"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skills" ADD CONSTRAINT "skills_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner_profiles" ADD CONSTRAINT "learner_profiles_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner_profiles" ADD CONSTRAINT "learner_profiles_user_organisation_fk" FOREIGN KEY ("user_id","organisation_id") REFERENCES "public"."users"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner_profiles" ADD CONSTRAINT "learner_profiles_job_role_organisation_fk" FOREIGN KEY ("job_role_id","organisation_id") REFERENCES "public"."job_roles"("id","organisation_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner_skill_levels" ADD CONSTRAINT "learner_skill_levels_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner_skill_levels" ADD CONSTRAINT "learner_skill_levels_user_organisation_fk" FOREIGN KEY ("user_id","organisation_id") REFERENCES "public"."users"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner_skill_levels" ADD CONSTRAINT "learner_skill_levels_skill_organisation_fk" FOREIGN KEY ("skill_id","organisation_id") REFERENCES "public"."skills"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "job_roles_org_lower_name" ON "job_roles" USING btree ("organisation_id",lower("name"));--> statement-breakpoint
CREATE INDEX "role_skill_targets_skill" ON "role_skill_targets" USING btree ("skill_id");--> statement-breakpoint
CREATE UNIQUE INDEX "skills_org_lower_name" ON "skills" USING btree ("organisation_id",lower("name"));--> statement-breakpoint
CREATE INDEX "learner_profiles_job_role" ON "learner_profiles" USING btree ("job_role_id");--> statement-breakpoint
CREATE INDEX "learner_skill_levels_skill" ON "learner_skill_levels" USING btree ("skill_id");