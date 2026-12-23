-- Learner needs no row: every active person can learn.
INSERT INTO "role_assignments" ("organisation_id", "user_id", "role") SELECT "organisation_id", "id", "role" FROM "users" WHERE "role" <> 'learner';--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "role";
