# Final delivery validation

The worktree started from `bff59a5` on 3 December 2026. The official PDF's
printed deadline is 1 December 2026. The [requirements matrix](final-requirements.md)
contains the 105 mandatory and two optional rows. The academic mark and acceptance
of work after the deadline are outside this technical assessment.

## Recorded verification

| Check | Result | Process exit |
|---|---|---:|
| Clean npm ci and image build | Node 22.23.4, Prisma Client 6.12.0 | 0 |
| Prisma generation and validation, ESLint, typecheck, build | Passed | 0 |
| Node 22 unit/HTTP suite | 155 specs, zero failures, seed 76541 | 0 |
| Fresh PostgreSQL 17.11 | All eight migrations applied; 80 specs passed, seed 73105 | 0 |
| Populated PostgreSQL 17.11 upgrade | Old seven migrations and seed, then new migration; 1,010 name rows, zero fold mismatches, 80 specs passed, seed 73104 | 0 |
| Prior focused PostgreSQL Auth repetitions | Six specs passed five consecutive times; final suites include them | 0 |
| Production-like Compose | Passed healthy boot and negative configuration/migration tests | 0 |
| npm audit, high threshold and production-only | Zero findings in each invocation | 0 |
| Redocly CLI 2.87.0 | OpenAPI valid | 0 |
| k6 authenticated PATCH, run 11 | 4,083 requests with 4,083 valid audits; zero failures; p95 114.23 ms | 0 |
| k6 stored-fold read, runs 14 to 16 | Search p95 110.96, 91.03, 97.56 ms; all route thresholds passed; zero errors or failed checks | 0, 0, 0 |
| Git whitespace check | Passed with CRLF-aware settings | 0 |

The first follow-up unit execution found an assertion using the old 100-character
village-slug limit. The assertion now checks the public contract at 120 and 121
characters. Governorate validation remains at 100 characters.

The baseline Node 22 unit/HTTP suite passed 143 specs after the required CI
environment was supplied. The same-key village regression failed on the
baseline with PostgreSQL SQLSTATE 23505 (Jasmine exit 3). Earlier attempts
also exposed rate-limit counters shared across test apps and query-string
leakage through pino-http's child serializer. The fixes preserve the real
limits and exercise the app with a new container in each test scope.

## Local reproduction

The delivery container uses Node 22. Run `npm ci`, `npx prisma generate`,
`npx prisma validate`, `npm run lint`, `npm run typecheck`, `npm test`,
and `npm run build`. The unit/HTTP tests need the test environment in CI.
For Docker, build the image with `docker build --target build -t qaryati-final-completion:closure .`.
Inspect the original Compose configuration without expanding its environment to
a report. The smoke script generates disposable credentials, binds the API to
loopback, disables the PostgreSQL host port, and creates its own tmpfs database:

```sh
node test/operations/compose-smoke.cjs
```

The smoke checks successful and failed migration startup ordering, schema
availability, liveness/readiness, public reads, JWT login and protected reads,
unauthorized requests, CORS and preflight, rate limiting, malformed JSON,
request correlation and log redaction. It never prints its generated credentials.
Its failed migration run deliberately exits with status 19 and must leave the
API stopped. Unreachable database and placeholder JWT runs fail on container
startup with status 1. No actual production system is contacted.

To reproduce the PostgreSQL tests from Windows PowerShell, run the following
from a fresh PowerShell session in the feature worktree. The test database is private to its container network
namespace. No host database port is exposed.

```powershell
$db = "qaryati-validation-$([guid]::NewGuid().ToString('N'))"
$testPassword = [guid]::NewGuid().ToString('N')
$env:POSTGRES_PASSWORD = $testPassword
$env:TEST_DATABASE_URL = "postgresql://qaryati_test:${testPassword}@127.0.0.1:55434/qaryati_test"
$image = 'qaryati-final-completion:closure'
$root = (Get-Location).Path
$mounts = @(
  '--mount', "type=bind,source=$root/test/integration,target=/app/test/integration,readonly",
  '--mount', "type=bind,source=$root/jasmine.integration.json,target=/app/jasmine.integration.json,readonly",
  '--mount', "type=bind,source=$root/jasmine-loader.cjs,target=/app/jasmine-loader.cjs,readonly"
)
docker run -d --name $db --network none --tmpfs /var/lib/postgresql/data -e POSTGRES_DB=qaryati_test -e POSTGRES_USER=qaryati_test -e POSTGRES_PASSWORD postgres:17-alpine -p 55434
if ($LASTEXITCODE) { throw 'Could not create disposable PostgreSQL' }
try {
  for ($attempt = 0; $attempt -lt 40; $attempt++) {
    docker exec $db pg_isready -h 127.0.0.1 -p 55434 -q
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Milliseconds 500
  }
  docker run --rm --network "container:$db" @mounts -e TEST_DATABASE_URL $image node -r ts-node/register test/integration/database.ts deploy
  if ($LASTEXITCODE) { throw 'Migration failed' }
  foreach ($attempt in 1..5) {
    docker run --rm --network "container:$db" @mounts -e TEST_DATABASE_URL $image npm run test:integration -- --filter='auth persistence against PostgreSQL'
    if ($LASTEXITCODE) { throw "Auth repetition $attempt failed" }
  }
  foreach ($seed in 73101..73103) {
    docker run --rm --network "container:$db" @mounts -e TEST_DATABASE_URL $image npm run test:integration -- "--seed=$seed"
    if ($LASTEXITCODE) { throw "Full integration repetition $seed failed" }
  }
} finally {
  docker stop $db | Out-Null
  docker rm $db | Out-Null
  Remove-Item Env:POSTGRES_PASSWORD, Env:TEST_DATABASE_URL -ErrorAction SilentlyContinue
}
```

For the populated upgrade, deploy the seven migrations with the retained
`qaryati-final-completion:delivery` image and seed through
`test/integration/fixtures.ts`. Then run the same deploy command with the
closure image on that disposable database and run the integration suite.
Compare both generated columns with `lower(value)` and
`lower(value_normalized)` using `IS DISTINCT FROM`. The domain contract tests
also update an inherited alias and check that the old lookup no longer matches.

The fixture counter checks use verified, non-deleted `fixture-village-%` rows
(1,000 total, 105 in the north), and require zero users with generated
`auth-db-%` addresses, zero temporary lifecycle/review/domain village rows,
and both append-only triggers enabled. The HTTP auth race takes a token row
lock on a separate transaction and confirms both rotations are waiting in
`pg_stat_activity` before releasing it. The rollback probe applies a CHECK
constraint for one synthetic token hash on the private database, verifies that
a rejection restores the original claim/replacement state, and removes the
test constraint.

```sh
npm audit
npm audit --audit-level=high
npm audit --omit=dev
npm exec --yes --package=@redocly/cli@2.87.0 -- redocly lint docs/api/openapi.yaml --extends=spec
git -c core.whitespace=cr-at-eol diff --check
```

## Dependency and secret review

The original lockfile reported four moderate development findings in glob,
minimatch and the TypeScript ESLint parser chain. The final dependency set uses
ESLint 10.16.0, `@typescript-eslint/parser` 8.74.0, a Jasmine-scoped override to
glob 14.0.7, and minimatch 11.0.10. The transitive cross-spawn 7.1.2 fix remains.
The relevant advisories were
[GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4),
[GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c),
[GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), and
[GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4).

Gitleaks 8.30.0 scanned branch/remote history in redacted mode. Its two matches
were committed CI-only fixture signing strings in `.github/workflows/ci.yml`,
in `06dfda6` and `1f6b1bb`. A redacted snapshot of the feature files excluding
ignored paths reported only the current CI fixture. Credential-shaped JWTs
and credential-key fields were separately checked in benchmark artifacts without
printing values. The original untracked environment and the stash were excluded
from that scan. The Docker smoke generated unique credentials and checked that
raw tokens, passwords and the signing key never appeared in collected API logs.

## Independent and external checks

The independent review checked transaction order, source-lineage behavior,
duplicate prevention, rollback, logging, benchmark request semantics and
repeatability. The original worktree and backup stash were checked separately.
The course specification sets no required number of real-data rows or geographic
quota. The verified real-data seed remains separate from synthetic tests.

OpenAPI is importable into Postman or API-Dog and validates with Redocly.
Team decision #33 records the team's choice. No instructor approval of an
alternative or acceptance of late work was found. Remote GitHub Actions remain
pending until an authorized push and review.
