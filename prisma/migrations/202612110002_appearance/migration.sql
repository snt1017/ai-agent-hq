CREATE TABLE "WorkspaceAppearance" (
  "id" INTEGER PRIMARY KEY CHECK ("id" = 1),
  "settings" JSONB NOT NULL
);
