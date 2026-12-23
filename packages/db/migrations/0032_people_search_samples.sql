-- Written by hand: drizzle-kit does not generate statistics targets.
-- With the usual 100 samples, a search for a sampled person is taken to match 1% of everyone, and reads them all.
ALTER TABLE "users" ALTER COLUMN "display_name" SET STATISTICS 1000, ALTER COLUMN "email" SET STATISTICS 1000;--> statement-breakpoint
-- Not on a new install: Postgres would note "users" as empty, and plan badly for the first people added.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "users") THEN
    ANALYZE "users";
  END IF;
END $$;
