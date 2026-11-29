CREATE TABLE "village_locations" (
  "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "village_id" BIGINT NOT NULL,
  "latitude" DECIMAL(9, 6) NOT NULL,
  "longitude" DECIMAL(9, 6) NOT NULL,
  "description" TEXT,
  "origin" TEXT NOT NULL DEFAULT 'manual',
  "status" TEXT NOT NULL DEFAULT 'proposed',
  "supersedes_id" BIGINT,
  "source_id" BIGINT,
  "created_by" BIGINT NOT NULL,
  "reviewed_by" BIGINT,
  "reviewed_at" TIMESTAMPTZ(6),
  "review_note" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "village_locations_origin_check" CHECK ("origin" IN ('manual', 'geocoder')),
  CONSTRAINT "village_locations_status_check"
    CHECK ("status" IN ('proposed', 'verified', 'disputed', 'rejected', 'superseded')),
  CONSTRAINT "village_locations_village_id_fkey"
    FOREIGN KEY ("village_id") REFERENCES "villages"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "village_locations_supersedes_id_fkey"
    FOREIGN KEY ("supersedes_id") REFERENCES "village_locations"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "village_locations_source_id_fkey"
    FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "village_locations_created_by_fkey"
    FOREIGN KEY ("created_by") REFERENCES "app_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "village_locations_reviewed_by_fkey"
    FOREIGN KEY ("reviewed_by") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "village_locations_village_id_idx" ON "village_locations"("village_id");
CREATE INDEX "village_locations_status_deleted_at_idx" ON "village_locations"("status", "deleted_at");
CREATE INDEX "village_locations_source_id_idx" ON "village_locations"("source_id");
CREATE UNIQUE INDEX "village_locations_one_verified_per_village_idx"
  ON "village_locations"("village_id")
  WHERE "status" = 'verified' AND "deleted_at" IS NULL;

CREATE TABLE "geographic_relations" (
  "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "village_id" BIGINT NOT NULL,
  "place_name_ar" TEXT NOT NULL,
  "place_name_en" TEXT NOT NULL,
  "place_type" TEXT NOT NULL,
  "related_village_id" BIGINT,
  "relation" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'proposed',
  "supersedes_id" BIGINT,
  "source_id" BIGINT,
  "created_by" BIGINT NOT NULL,
  "reviewed_by" BIGINT,
  "reviewed_at" TIMESTAMPTZ(6),
  "review_note" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "geographic_relations_place_type_check"
    CHECK ("place_type" IN ('village', 'city', 'municipality')),
  CONSTRAINT "geographic_relations_relation_check"
    CHECK ("relation" IN ('nearby', 'part_of', 'administered_by')),
  CONSTRAINT "geographic_relations_status_check"
    CHECK ("status" IN ('proposed', 'verified', 'disputed', 'rejected', 'superseded')),
  CONSTRAINT "geographic_relations_village_id_fkey"
    FOREIGN KEY ("village_id") REFERENCES "villages"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "geographic_relations_related_village_id_fkey"
    FOREIGN KEY ("related_village_id") REFERENCES "villages"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "geographic_relations_supersedes_id_fkey"
    FOREIGN KEY ("supersedes_id") REFERENCES "geographic_relations"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "geographic_relations_source_id_fkey"
    FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "geographic_relations_created_by_fkey"
    FOREIGN KEY ("created_by") REFERENCES "app_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "geographic_relations_reviewed_by_fkey"
    FOREIGN KEY ("reviewed_by") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "geographic_relations_village_id_idx" ON "geographic_relations"("village_id");
CREATE INDEX "geographic_relations_related_village_id_idx" ON "geographic_relations"("related_village_id");
CREATE INDEX "geographic_relations_status_deleted_at_idx" ON "geographic_relations"("status", "deleted_at");
CREATE INDEX "geographic_relations_source_id_idx" ON "geographic_relations"("source_id");

CREATE TABLE "landmarks" (
  "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "village_id" BIGINT NOT NULL,
  "name_ar" TEXT NOT NULL,
  "name_en" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "description" TEXT,
  "latitude" DECIMAL(9, 6),
  "longitude" DECIMAL(9, 6),
  "protection_status" TEXT NOT NULL DEFAULT 'none',
  "status" TEXT NOT NULL DEFAULT 'proposed',
  "supersedes_id" BIGINT,
  "source_id" BIGINT,
  "created_by" BIGINT NOT NULL,
  "reviewed_by" BIGINT,
  "reviewed_at" TIMESTAMPTZ(6),
  "review_note" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "landmarks_type_check"
    CHECK ("type" IN ('archaeological', 'spring', 'religious', 'traditional_building', 'viewpoint', 'other')),
  CONSTRAINT "landmarks_protection_status_check"
    CHECK ("protection_status" IN ('none', 'national', 'unesco_listed', 'unesco_tentative')),
  CONSTRAINT "landmarks_status_check"
    CHECK ("status" IN ('proposed', 'verified', 'disputed', 'rejected', 'superseded')),
  CONSTRAINT "landmarks_village_id_fkey"
    FOREIGN KEY ("village_id") REFERENCES "villages"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "landmarks_supersedes_id_fkey"
    FOREIGN KEY ("supersedes_id") REFERENCES "landmarks"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "landmarks_source_id_fkey"
    FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "landmarks_created_by_fkey"
    FOREIGN KEY ("created_by") REFERENCES "app_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "landmarks_reviewed_by_fkey"
    FOREIGN KEY ("reviewed_by") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "landmarks_village_id_idx" ON "landmarks"("village_id");
CREATE INDEX "landmarks_status_deleted_at_idx" ON "landmarks"("status", "deleted_at");
CREATE INDEX "landmarks_source_id_idx" ON "landmarks"("source_id");

CREATE TABLE "cultural_items" (
  "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "village_id" BIGINT NOT NULL,
  "category" TEXT NOT NULL,
  "name_ar" TEXT NOT NULL,
  "name_en" TEXT NOT NULL,
  "description" TEXT,
  "status" TEXT NOT NULL DEFAULT 'proposed',
  "supersedes_id" BIGINT,
  "source_id" BIGINT,
  "created_by" BIGINT NOT NULL,
  "reviewed_by" BIGINT,
  "reviewed_at" TIMESTAMPTZ(6),
  "review_note" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "cultural_items_category_check"
    CHECK ("category" IN ('craft', 'food', 'practice', 'other')),
  CONSTRAINT "cultural_items_status_check"
    CHECK ("status" IN ('proposed', 'verified', 'disputed', 'rejected', 'superseded')),
  CONSTRAINT "cultural_items_village_id_fkey"
    FOREIGN KEY ("village_id") REFERENCES "villages"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "cultural_items_supersedes_id_fkey"
    FOREIGN KEY ("supersedes_id") REFERENCES "cultural_items"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "cultural_items_source_id_fkey"
    FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "cultural_items_created_by_fkey"
    FOREIGN KEY ("created_by") REFERENCES "app_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "cultural_items_reviewed_by_fkey"
    FOREIGN KEY ("reviewed_by") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "cultural_items_village_id_idx" ON "cultural_items"("village_id");
CREATE INDEX "cultural_items_status_deleted_at_idx" ON "cultural_items"("status", "deleted_at");
CREATE INDEX "cultural_items_source_id_idx" ON "cultural_items"("source_id");

CREATE TABLE "economic_activities" (
  "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "village_id" BIGINT NOT NULL,
  "category" TEXT NOT NULL,
  "name_ar" TEXT NOT NULL,
  "name_en" TEXT NOT NULL,
  "description" TEXT,
  "status" TEXT NOT NULL DEFAULT 'proposed',
  "supersedes_id" BIGINT,
  "source_id" BIGINT,
  "created_by" BIGINT NOT NULL,
  "reviewed_by" BIGINT,
  "reviewed_at" TIMESTAMPTZ(6),
  "review_note" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "economic_activities_category_check"
    CHECK ("category" IN ('crop', 'craft', 'industry', 'livestock', 'other')),
  CONSTRAINT "economic_activities_status_check"
    CHECK ("status" IN ('proposed', 'verified', 'disputed', 'rejected', 'superseded')),
  CONSTRAINT "economic_activities_village_id_fkey"
    FOREIGN KEY ("village_id") REFERENCES "villages"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "economic_activities_supersedes_id_fkey"
    FOREIGN KEY ("supersedes_id") REFERENCES "economic_activities"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "economic_activities_source_id_fkey"
    FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "economic_activities_created_by_fkey"
    FOREIGN KEY ("created_by") REFERENCES "app_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "economic_activities_reviewed_by_fkey"
    FOREIGN KEY ("reviewed_by") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "economic_activities_village_id_idx" ON "economic_activities"("village_id");
CREATE INDEX "economic_activities_status_deleted_at_idx" ON "economic_activities"("status", "deleted_at");
CREATE INDEX "economic_activities_source_id_idx" ON "economic_activities"("source_id");

CREATE TABLE "facilities" (
  "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "village_id" BIGINT NOT NULL,
  "type" TEXT NOT NULL,
  "name_ar" TEXT NOT NULL,
  "name_en" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'proposed',
  "supersedes_id" BIGINT,
  "source_id" BIGINT,
  "created_by" BIGINT NOT NULL,
  "reviewed_by" BIGINT,
  "reviewed_at" TIMESTAMPTZ(6),
  "review_note" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "facilities_type_check"
    CHECK ("type" IN ('school', 'clinic', 'library', 'community_center', 'park', 'sports', 'other')),
  CONSTRAINT "facilities_status_check"
    CHECK ("status" IN ('proposed', 'verified', 'disputed', 'rejected', 'superseded')),
  CONSTRAINT "facilities_village_id_fkey"
    FOREIGN KEY ("village_id") REFERENCES "villages"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "facilities_supersedes_id_fkey"
    FOREIGN KEY ("supersedes_id") REFERENCES "facilities"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "facilities_source_id_fkey"
    FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "facilities_created_by_fkey"
    FOREIGN KEY ("created_by") REFERENCES "app_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "facilities_reviewed_by_fkey"
    FOREIGN KEY ("reviewed_by") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "facilities_village_id_idx" ON "facilities"("village_id");
CREATE INDEX "facilities_status_deleted_at_idx" ON "facilities"("status", "deleted_at");
CREATE INDEX "facilities_source_id_idx" ON "facilities"("source_id");
