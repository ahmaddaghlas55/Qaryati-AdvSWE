# Qaryati

Qaryati is a versioned REST API for structured, sourced, reviewed information about Palestinian villages.

## Stack

Node.js 22, TypeScript, Express 5, PostgreSQL 17, Prisma, Zod, pino, Jasmine, Docker, and GitHub Actions.

## Local development

Prerequisites: Node.js 22.13 or later in the Node 22 release line and Docker with Compose.

```sh
cp .env.example .env
docker compose up --build --wait
```

Compose starts PostgreSQL, applies pending Prisma migrations with a one-shot
migration service, then starts the API. Existing named database volumes are
preserved. The API is available at `http://localhost:3000`; check
`http://localhost:3000/health` and `http://localhost:3000/ready`.

Run locally with `npm install`, a PostgreSQL database, and `npm run dev`. Run tests with `npm test`; run integration tests with `npm run test:integration`.

Compose publishes PostgreSQL on host port `5434` and uses `db:5432` inside the Compose network. Replace the placeholder secrets in `.env` before use. To apply migrations explicitly without resetting data, run `docker compose run --rm migrate`. For a host Node.js process, set `DATABASE_URL` to your local database on `127.0.0.1:5434`, apply migrations with `npm run db:migrate`, and start with `node --env-file=.env --watch -r ts-node/register src/server.ts`.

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

The running API exposes public reads for governorates, villages, village names and sources, plus authentication, user-role management, submissions, verification, audit, and domain routes. See the [public API documentation](docs/api/current-public-api.md) and [OpenAPI specification](docs/api/openapi.yaml) for the documented public contract, pagination, sorting and error envelope. Authenticated write and review routes are implemented; verify each domain workflow against its tests before relying on it in deployment.

The [authentication and security documentation](docs/auth-security.md) and [domain workflows](docs/domain-workflows.md) describe roles, tokens and moderation. The [geocoding ADR](docs/adr/0008-geocoding-provider-and-resilience.md) describes the Nominatim adapter and fallback; geocoding is not currently invoked by public reads.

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

The test service uses temporary PostgreSQL storage, so apply migrations again after restarting it. The HTTP proposal/review lifecycle spec runs in this same isolated suite. CI currently provisions PostgreSQL and invokes the integration suite; it also runs lint, typecheck, unit tests, build, Docker image build, and `npm audit --audit-level=high`.

For k6 setup, read and authenticated-write commands, historical measurements, and outstanding benchmark evidence, see [Performance testing](docs/performance.md). Performance runs use only the isolated test database and must not call Nominatim.

## Architecture decisions

- [ADR-0002 — Monolithic Layered Architecture](docs/adr/0002-modular-monolith.md)
- [ADR-0007 — Public Historical Name Visibility](docs/adr/0007-public-historical-name-visibility.md)
- [ADR-0006 — In-Memory LRU Caching](docs/adr/0006-caching-strategy.md)
- [ADR-0009 — Roles and Verification Workflow](docs/adr/0009-roles-and-verification-workflow.md)
- [ADR-0010 — Authentication Tokens and Hashing](docs/adr/0010-authentication-tokens-and-hashing.md)
- [ADR index](docs/adr/README.md)

## Runtime and known limits

The team decision register selects Node.js 22, matching Docker and CI. The
older [rulebook](CONTRIBUTING.md) still specifies Node.js 20 and needs owner
confirmation before that normative file is changed. Local checks in this
workspace used Node.js 24.13.1. The final checks also ran inside Node 22.23.4 delivery containers.

The current API has no public registration endpoint. The isolated PostgreSQL
suite passed 58 specs, including the authenticated proposal/review lifecycle.
Fresh five-minute read and authenticated-write baselines are recorded in
[performance testing](docs/performance.md); no optimization comparison is
claimed. The migration-gated Compose startup was smoke-tested with a separate
project and ports, preserving the development volume. Node 22 remains the team
decision, but local code checks used Node 24.13.1; the older rulebook's Node 20
statement still needs Ahmad's confirmation before changing that normative file.

For the final local checks, see the [validation evidence](docs/final-validation.md)
and the [course requirements matrix](docs/final-requirements.md). The
production-like Compose smoke test is reproducible with
`node test/operations/compose-smoke.cjs`.
