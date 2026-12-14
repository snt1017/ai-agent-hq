-- A null value preserves the original assignment policy for existing tasks.
ALTER TABLE "Task" ADD COLUMN "autoConsult" BOOLEAN;
