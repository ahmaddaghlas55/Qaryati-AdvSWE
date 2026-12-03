# Qaryati Architecture

## System overview

Qaryati is an API-only modular monolith. Express owns HTTP concerns, while feature
modules own domain behavior. The application is deployed as one Node.js process
with PostgreSQL persistence and an optional outbound Nominatim integration.

```mermaid
flowchart TB
  C[API client]
  subgraph Express["Express application"]
    H[Helmet and CORS]
    RID[Request-ID middleware]
    RL[General and auth rate limiters]
    JSON[JSON body parsing]
    R[Feature routers]
    MW[Authentication and role middleware]
    CT[Controllers]
    S[Services]
    ERR[Not-found and structured error handlers]
  end
  subgraph Modules["Feature modules"]
    GOV[Governorates]
    VIL[Villages and names]
    DOM[Population history heritage economy]
    SUB[Submissions]
    REV[Verification]
    AUD[Audit]
  end
  C --> H --> RID --> RL --> JSON --> R
  R --> MW
  R --> CT --> S
  S --> RI[Repository interfaces]
  RI --> PR[Prisma repository adapters]
  PR --> PG[(PostgreSQL 17)]
  S --> GP[GeocodingProvider abstraction]
  GP --> NOM[Nominatim HTTP adapter]
  NOM --> OSM[(Nominatim public service)]
  S --> UOW[UnitOfWork]
  UOW --> PG
  ERR --> C
```

## Runtime boundaries

`src/app.ts` composes middleware and mounts routers. `src/container.ts` is the
composition root: it creates the Prisma client, authentication services, cache,
rate limiters, repositories, services, controllers, and the Nominatim provider.
Feature modules expose controllers and services through interfaces rather than
importing another module's internals.

Middleware runs in this order: Helmet, CORS, request ID, general rate limiting,
JSON parsing, versioned routers, and finally not-found/error handlers. Auth routes
and write routes use authentication middleware. Review, soft-delete, restore,
audit, and role routes additionally enforce role policies.

## Layering

- Routers map HTTP methods and paths.
- Controllers validate Zod input and shape HTTP responses.
- Services enforce domain rules and remain independent of Express and Prisma.
- Repository interfaces express persistence operations.
- `*.prisma-repository.ts` adapters own Prisma queries and convert Prisma/SQL types
  to API-safe strings and numbers.
- Shared infrastructure contains logging, errors, request context, cache, Prisma,
  clocks, and transaction support.

## Authorization boundaries

Auth verifies the access token and loads the active account's current role.
HTTP middleware rejects requests before the controller when route-level privileges
are missing. Domain services also enforce operation-specific privileges, ownership
and valid state transitions for callers outside HTTP. The shared actor and role
definitions serve both layers. Public visibility and historical display rules
belong to each read model.

## Persistence

PostgreSQL is the source of truth. Prisma validates the schema and performs typed
CRUD and migrations. Parameterized `$queryRaw` SQL is used for village search,
filtered list/count queries, population reports, and other public read shapes.
Raw SQL binds user input through `Prisma.sql`; it does not interpolate it.

Fact rows use status, review, supersession, provenance, timestamps, and soft
deletion. Public reads require `verified` and `deleted_at IS NULL` unless the
history endpoint explicitly includes `superseded` names/events.

## Transactions and auditing

`UnitOfWork.run()` wraps linked operations in `Prisma.$transaction`. Submission,
review, revision, soft-delete, and restore paths use that boundary for business
changes and append-only audit entries. External geocoding calls stay outside
database transactions.

## Geocoding

`GeocodingProvider` is vendor-independent. `NominatimGeocodingProvider` is
constructed in `container.ts`, uses the configured identifying User-Agent, times
out after 4 seconds, performs no retry, serializes outbound calls with a
one-second process-local throttle, and caches successful responses for 24 hours.
Misses and failures are not cached. The route suggests coordinates; it never
overwrites verified coordinates.

## Logging and errors

Pino provides structured JSON logging. Request-ID middleware establishes request
context and the error handler returns `code`, `message`, `details`, `requestId`,
and `timestamp`. Unexpected errors are logged without exposing internals.

## Justification and trade-offs

- A modular monolith matches the course scope and avoids distributed consistency
  and deployment complexity.
- Prisma improves type safety; native SQL covers search and report operations.
- In-memory LRU caching avoids infrastructure cost but is process-local.
- A single verified fact/supersession model preserves evidence and conflicts,
  at the cost of more joins and review-specific writes.
- The provider abstraction makes Nominatim replaceable and keeps network failures
  outside core domain logic.
