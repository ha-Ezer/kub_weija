-- Agent saved searches and future per-user JSON preferences
ALTER TABLE "users" ADD COLUMN "preferences" JSONB NOT NULL DEFAULT '{}';
