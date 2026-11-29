# Qaryati

Qaryati is a versioned REST API for structured, sourced, reviewed information about Palestinian villages.

## Stack

Node.js 22, TypeScript, Express 5, PostgreSQL 17, Prisma, Zod, pino, Jasmine, Docker, and GitHub Actions.

## Local development

Prerequisites: Node.js 22 and Docker with Compose.

```sh
cp .env.example .env
docker compose up --build
```

The API is available at `http://localhost:3000`; migrations can be applied with `docker compose run --rm api npx prisma migrate deploy`.

Run locally with `npm install`, a PostgreSQL database, and `npm run dev`. Run tests with `npm test`; run integration tests with `npm run test:integration`.

Compose publishes PostgreSQL on host port `5434` and uses `db:5432` inside the Compose network. Copy the placeholders from `.env.example` and supply local values. Run the migration command above before checking `/ready`. For a host Node.js process, set `DATABASE_URL` to your local database on `127.0.0.1:5434` and load the rest of the environment with `node --env-file=.env --watch -r ts-node/register src/server.ts`.

## Architecture

The project follows the modular monolith and layered dependency rules in `qaryati-starter-guide.md`. Future modules plug into the composition root in `src/container.ts`.

```mermaid
flowchart LR
    HTTP --> Routes --> Controllers --> Services --> Interfaces["Repository interfaces"]
    Prisma["Prisma adapters"] -. implement .-> Interfaces
    Prisma --> PostgreSQL
```

Controllers validate and format HTTP requests and responses. Services apply domain rules through repository interfaces. Persistence adapters own Prisma and map database values to API-safe types. The [ERD and modeling notes](qaryati-starter-guide.md#4-database) describe the domain, and the [Prisma schema](prisma/schema.prisma) shows the persisted models.

## API and current scope

The running API exposes public reads for governorates, villages, village names and sources. See the [public API documentation](docs/api/current-public-api.md) and [OpenAPI specification](docs/api/openapi.yaml) for requests, pagination, sorting and the error envelope.

The [authentication and security design](docs/auth-security.md) and [domain workflows](docs/domain-workflows.md) cover roles, tokens and moderation. Auth, writes, review, population and event routes await application integration. The [geocoding design](docs/adr/0008-geocoding-provider-and-resilience.md) describes the Nominatim adapter and fallback. Geocoding and LRU caching await integration with public reads.

## Tests

```sh
npm ci
npx prisma generate
npm run lint
npm run typecheck
npm test
npm run build
```

Jasmine unit tests use fakes. Supertest integration tests exercise the public API with real PostgreSQL and synthetic, repeatable fixtures. Start the dedicated test service from the repository root.

```sh
docker compose -p qaryati-package-d-test -f test/integration/compose.yml up -d --wait
```

Set the dedicated connection URL in your shell.

```sh
export TEST_DATABASE_URL=postgresql://qaryati_test:qaryati_test_only@127.0.0.1:55434/qaryati_test
```

In PowerShell, use `$env:TEST_DATABASE_URL = 'postgresql://qaryati_test:qaryati_test_only@127.0.0.1:55434/qaryati_test'`.

```sh
node -r ts-node/register test/integration/database.ts deploy
npm run test:integration
docker compose -p qaryati-package-d-test -f test/integration/compose.yml down
```

The test service uses temporary PostgreSQL storage, so apply migrations again after restarting it. For k6 setup, commands and measured results, see [Performance testing](docs/performance.md).

## Architecture decisions

- [ADR-0002 — Monolithic Layered Architecture](docs/adr/0002-modular-monolith.md)
- [ADR-0007 — Public Historical Name Visibility](docs/adr/0007-public-historical-name-visibility.md)
- [ADR-0006 — In-Memory LRU Caching](docs/adr/0006-caching-strategy.md)
- [ADR index](docs/adr/README.md)
