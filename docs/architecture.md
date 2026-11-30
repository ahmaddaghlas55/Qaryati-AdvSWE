# Qaryati Architecture

## Runtime structure

Qaryati is a modular monolith. HTTP routing and controllers are feature modules;
controllers validate requests and format responses. Services contain domain rules
and depend on repository interfaces. Prisma repositories are the only persistence
adapters that import `@prisma/client`.

```mermaid
flowchart LR
  Client --> Router
  Router --> Controller
  Controller --> Service
  Service --> Repository
  Repository --> Prisma
  Prisma --> PostgreSQL
  Service --> GeocodingProvider
  GeocodingProvider --> Nominatim
```

Dependency injection is assembled in `src/container.ts`. The composition root
creates Prisma repositories, services, controllers, middleware, caches, and the
Nominatim provider. Application startup is defined in `src/app.ts`.

## Persistence and transactions

PostgreSQL is the source of truth. Prisma provides typed CRUD and migrations;
parameterized `$queryRaw` SQL is used where complex public reads require filtering
and aggregation. Linked writes use the existing Prisma `UnitOfWork` transaction
wrapper so business changes and audit records commit together.

External HTTP calls occur outside database transactions. Geocoding failures return
an empty result and never affect the core village read flow. Successful responses
are cached in memory for 24 hours; misses and failures are not cached.

## Public data boundary

Public village, population, history, heritage, economy, and facility reads use
verified, non-deleted records. Proposed and rejected facts remain behind
submission and review workflows. Village names expose verified or superseded
names and exclude soft-deleted rows. Source-backed records retain provenance.

## Tradeoffs

- A modular monolith keeps deployment and transactions simple.
- Prisma improves type safety; targeted native SQL preserves existing list and
  aggregation behavior.
- In-memory caching and throttling avoid infrastructure cost but are process-local.
- A process-local Nominatim limit does not guarantee a global limit across
  independently scaled instances.
- Separate reviewable fact rows preserve provenance and conflicting source data.
