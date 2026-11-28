ALTER TABLE "villages" DROP CONSTRAINT "villages_slug_key";
CREATE INDEX "villages_slug_idx" ON "villages"("slug");
CREATE UNIQUE INDEX "villages_verified_slug_key"
  ON "villages"("slug")
  WHERE "status" = 'verified' AND "deleted_at" IS NULL;

CREATE TABLE "population_records" (
  "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "village_id" BIGINT NOT NULL,
  "value" INTEGER NOT NULL,
  "reference_date" DATE NOT NULL,
  "date_precision" TEXT NOT NULL DEFAULT 'year',
  "is_conflict" BOOLEAN NOT NULL DEFAULT FALSE,
  "status" TEXT NOT NULL DEFAULT 'proposed',
  "supersedes_id" BIGINT,
  "source_id" BIGINT NOT NULL,
  "created_by" BIGINT NOT NULL,
  "reviewed_by" BIGINT,
  "reviewed_at" TIMESTAMPTZ(6),
  "review_note" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "population_records_value_check" CHECK ("value" >= 0),
  CONSTRAINT "population_records_precision_check"
    CHECK ("date_precision" IN ('year', 'month', 'day', 'decade', 'century')),
  CONSTRAINT "population_records_status_check"
    CHECK ("status" IN ('proposed', 'verified', 'disputed', 'rejected', 'superseded')),
  CONSTRAINT "population_records_village_id_fkey"
    FOREIGN KEY ("village_id") REFERENCES "villages"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "population_records_source_id_fkey"
    FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "population_records_created_by_fkey"
    FOREIGN KEY ("created_by") REFERENCES "app_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "population_records_reviewed_by_fkey"
    FOREIGN KEY ("reviewed_by") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "population_records_supersedes_id_fkey"
    FOREIGN KEY ("supersedes_id") REFERENCES "population_records"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "population_records_village_id_reference_date_idx"
  ON "population_records"("village_id", "reference_date");
CREATE INDEX "population_records_status_deleted_at_idx"
  ON "population_records"("status", "deleted_at");
CREATE INDEX "population_records_source_id_idx"
  ON "population_records"("source_id");

CREATE TABLE "historical_events" (
  "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "village_id" BIGINT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "event_date" DATE NOT NULL,
  "date_precision" TEXT NOT NULL DEFAULT 'year',
  "status" TEXT NOT NULL DEFAULT 'proposed',
  "supersedes_id" BIGINT,
  "source_id" BIGINT NOT NULL,
  "created_by" BIGINT NOT NULL,
  "reviewed_by" BIGINT,
  "reviewed_at" TIMESTAMPTZ(6),
  "review_note" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "historical_events_title_check" CHECK (length(trim("title")) > 0),
  CONSTRAINT "historical_events_precision_check"
    CHECK ("date_precision" IN ('year', 'month', 'day', 'decade', 'century')),
  CONSTRAINT "historical_events_status_check"
    CHECK ("status" IN ('proposed', 'verified', 'disputed', 'rejected', 'superseded')),
  CONSTRAINT "historical_events_village_id_fkey"
    FOREIGN KEY ("village_id") REFERENCES "villages"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "historical_events_source_id_fkey"
    FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "historical_events_created_by_fkey"
    FOREIGN KEY ("created_by") REFERENCES "app_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "historical_events_reviewed_by_fkey"
    FOREIGN KEY ("reviewed_by") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "historical_events_supersedes_id_fkey"
    FOREIGN KEY ("supersedes_id") REFERENCES "historical_events"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "historical_events_village_id_event_date_idx"
  ON "historical_events"("village_id", "event_date");
CREATE INDEX "historical_events_status_deleted_at_idx"
  ON "historical_events"("status", "deleted_at");
CREATE INDEX "historical_events_source_id_idx"
  ON "historical_events"("source_id");
