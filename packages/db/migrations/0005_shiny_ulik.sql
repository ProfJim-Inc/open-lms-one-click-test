ALTER TABLE "job_roles" ADD COLUMN "source" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "job_roles" ADD COLUMN "source_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "job_roles_org_source_source_id" ON "job_roles" USING btree ("organisation_id","source","source_id");