# Qaryati Database and ERD

## ERD

```mermaid
erDiagram
  APP_USER ||--o{ REFRESH_TOKEN : has
  APP_USER ||--o{ AUDIT_LOG : performs
  GOVERNORATE ||--o{ VILLAGE : contains
  APP_USER ||--o{ VILLAGE : creates
  APP_USER o|--o{ VILLAGE : reviews
  SOURCE o|--o{ VILLAGE : proves
  VILLAGE o|--o{ VILLAGE : supersedes
  VILLAGE ||--o{ VILLAGE_NAME : has
  VILLAGE ||--o{ VILLAGE_LOCATION : has
  VILLAGE ||--o{ GEOGRAPHIC_RELATION : has
  VILLAGE o|--o{ GEOGRAPHIC_RELATION : related_village
  VILLAGE ||--o{ POPULATION_RECORD : has
  VILLAGE ||--o{ HISTORICAL_EVENT : has
  VILLAGE ||--o{ LANDMARK : has
  VILLAGE ||--o{ CULTURAL_ITEM : has
  VILLAGE ||--o{ ECONOMIC_ACTIVITY : has
  VILLAGE ||--o{ FACILITY : has
  SOURCE o|--o{ VILLAGE_NAME : backs
  SOURCE o|--o{ VILLAGE_LOCATION : backs
  SOURCE o|--o{ GEOGRAPHIC_RELATION : backs
  SOURCE ||--o{ POPULATION_RECORD : backs
  SOURCE ||--o{ HISTORICAL_EVENT : backs
  SOURCE o|--o{ LANDMARK : backs
  SOURCE o|--o{ CULTURAL_ITEM : backs
  SOURCE o|--o{ ECONOMIC_ACTIVITY : backs
  SOURCE o|--o{ FACILITY : backs

  APP_USER {
    bigint id PK
    string email UK
    string password_hash
    string role
    boolean is_active
  }
  REFRESH_TOKEN {
    bigint id PK
    bigint user_id FK
    string token_hash
    timestamptz expires_at
  }
  GOVERNORATE {
    bigint id PK
    string slug UK
    string name_ar
    string name_en
  }
  SOURCE {
    bigint id PK
    string title
    string type
    string url
    int publication_year
    bigint created_by FK
  }
  VILLAGE {
    bigint id PK
    string slug
    bigint governorate_id FK
    text overview
    decimal elevation_m
    decimal area_km2
    string status
    bigint supersedes_id FK
    bigint source_id FK
    bigint created_by FK
    bigint reviewed_by FK
    timestamptz deleted_at
  }
  VILLAGE_NAME {
    bigint id PK
    bigint village_id FK
    string value
    string value_normalized
    string language
    string type
    boolean is_current
    string status
    bigint source_id FK
    timestamptz deleted_at
  }
  VILLAGE_LOCATION {
    bigint id PK
    bigint village_id FK
    decimal latitude
    decimal longitude
    text description
    string origin
    string status
  }
  GEOGRAPHIC_RELATION {
    bigint id PK
    bigint village_id FK
    bigint related_village_id FK
    string place_name_ar
    string place_name_en
    string place_type
    string relation
    string status
  }
  POPULATION_RECORD {
    bigint id PK
    bigint village_id FK
    bigint source_id FK
    int value
    date reference_date
    string date_precision
    boolean is_conflict
    string status
  }
  HISTORICAL_EVENT {
    bigint id PK
    bigint village_id FK
    bigint source_id FK
    string title
    text description
    date event_date
    string date_precision
    string status
  }
  LANDMARK {
    bigint id PK
    bigint village_id FK
    bigint source_id FK
    string name_ar
    string name_en
    string type
    string status
  }
  CULTURAL_ITEM {
    bigint id PK
    bigint village_id FK
    bigint source_id FK
    string category
    string name_ar
    string name_en
    string status
  }
  ECONOMIC_ACTIVITY {
    bigint id PK
    bigint village_id FK
    bigint source_id FK
    string category
    string name_ar
    string name_en
    string status
  }
  FACILITY {
    bigint id PK
    bigint village_id FK
    bigint source_id FK
    string type
    string name_ar
    string name_en
    string status
  }
  AUDIT_LOG {
    bigint id PK
    timestamptz occurred_at
    bigint actor_id FK
    string request_id
    string entity_type
    bigint entity_id
    string action
    jsonb old_value
    jsonb new_value
  }
```

## Modeling decisions

Fact rows use status, self-referential supersession, creator/reviewer actor fields,
review timestamps and notes, timestamps, source provenance, and `deletedAt`.
Public reads require `verified` and `deleted_at IS NULL`; name and event history
may expose separately agreed superseded records.

The governorate slug is unique. The migration removes the historical global village
slug constraint and adds a partial unique index for active verified slugs.
This permits proposed or deleted duplicate slugs while preventing public ambiguity.

VillageName has a partial unique index for one active current official name per
language. VillageLocation has a partial unique index for one active verified
location per village.

Population values are constrained to zero or greater. Source-backed conflicting
values remain separate and use `isConflict`; records are not silently overwritten.
Source is required for population and historical events.

## Provenance and audit

`Source` owns metadata and is linked to historical and geographic facts.
`AuditLog` stores actor, request ID, entity type/ID, action, before/after JSON,
and time. Migration triggers reject updates, deletes, and truncate operations,
making audit entries append-only.

## Important indexes

- governorate slug and village governorate/status/slug indexes;
- population `(villageId, referenceDate)`, status/deletion, and source indexes;
- historical event `(villageId, eventDate)`, status/deletion, and source indexes;
- location, geographic relation, landmark, cultural item, economic activity,
  facility, and source indexes;
- audit entity/actor indexes.

Status-like strings are constrained by migration CHECK constraints. Domain
ownership uses restrict foreign keys; optional reviewer and audit actors use
`ON DELETE SET NULL`.

## Native SQL

Village search/count, location relations, population reports, and public sorting
use parameterized `$queryRaw`. SQL tags bind values safely and apply the same
visibility filters used by Prisma. Native SQL is not used to bypass status or
soft-deletion rules.

### Stored village-name search folds

Migration `20261203160000_store_village_name_search_folds` adds PostgreSQL
stored generated columns for the locale-aware folds of `value` and
`value_normalized`. Search retains the original name records and source IDs.
The PostgreSQL 17 deployment uses UTF-8, for which ILIKE also folds both
operands before matching. The application does not write the generated fields.
The migration rewrites `village_names` and takes an exclusive table lock on an
existing database. Schedule that rewrite before deploying the API that queries
the new columns. Compose already finishes migrations before starting the API.
