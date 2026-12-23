-- Written by hand: drizzle-kit does not generate extensions. pg_trgm ships with Postgres.
CREATE EXTENSION IF NOT EXISTS "pg_trgm";--> statement-breakpoint
CREATE INDEX "users_org_sort_name" ON "users" USING btree ("organisation_id",lower(coalesce("display_name", "email")),"id");--> statement-breakpoint
CREATE INDEX "users_org_status_sort_name" ON "users" USING btree ("organisation_id","status",lower(coalesce("display_name", "email")),"id");--> statement-breakpoint
CREATE INDEX "users_search" ON "users" USING gin ("display_name" gin_trgm_ops,"email" gin_trgm_ops);--> statement-breakpoint
-- Moved last by hand: dropping first would keep readers of "users" out while the indexes build.
DROP INDEX "users_org_display_name";