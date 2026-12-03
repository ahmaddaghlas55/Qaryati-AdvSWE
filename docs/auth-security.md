# Authentication and Authorization

## Status and architecture

The root application mounts authentication, user-role, submission, verification,
audit, and domain routers. `src/server.ts` bootstraps the initial admin before
listening; Compose applies migrations before starting the API. There is no
public signup or admin-registration route. PostgreSQL-backed auth integration
coverage remains limited; the isolated HTTP lifecycle test passed as part of
the 58-spec integration suite, but refresh-token database concurrency and
rollback remain uncovered.

The module follows `AuthController -> AuthService -> AuthRepository -> PrismaAuthRepository`. Services depend on the repository interface and the `AuthCrypto`/`Clock` ports; Prisma types stay in the adapter.

## Credentials and tokens

- Passwords use bcrypt cost 12. Password input is bounded to bcrypt's 72-byte limit; password verification uses bcrypt comparison.
- Login rejects unknown, inactive, unsupported-role, and incorrect-password users with the same generic credential message.
- Access JWTs use HS256, the configured secret and `JWT_ACCESS_TTL` (15 minutes by default). Verification restricts the algorithm and requires a nonempty `sub`, integer `iat`/`exp`, and the configured lifetime. Accepted duration units are seconds, minutes, hours, and days.
- Refresh tokens contain 32 cryptographically random bytes encoded as base64url. The API returns the raw token once; persistence receives only its SHA-256 digest. `JWT_REFRESH_TTL` sets the lifetime (seven days by default) for issuance and rotation.
- Refresh replaces the old token in a Serializable Prisma transaction, records `replacedBy`, and marks the old token revoked. Reuse of a revoked token revokes the user's other active refresh tokens. Logout revokes by digest. Inactive users cannot log in, refresh, or authenticate with an access token.
- Auth code does not log credentials, password hashes, JWTs, or raw refresh tokens. Public user DTOs contain only ID, email, and role.

## Admin bootstrap

The owned service contract is:

```ts
bootstrapInitialAdmin(email?: string, password?: string): Promise<boolean>
```

Both values absent returns `false` without hashing or repository access. Partial, malformed, empty, or over-72-byte credentials raise a generic `ValidationError` without embedding credential values. Valid email is trimmed/lowercased; the password is bcrypt-hashed before repository access. The Prisma repository checks that there are zero users and creates an active `admin` in a Serializable transaction. It returns `false` when a user already exists; it never promotes or overwrites an existing account.

This operation runs in `src/server.ts` before the API listens. Compose migrations run first. The current environment schema requires both `ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD`; partial or malformed credentials fail validation and prevent startup. Do not expose this operation over HTTP or log the supplied values.

**Startup behavior:**

1. `src/config/env.ts` validates bootstrap credentials and token lifetimes at startup.
2. `src/container.ts` constructs auth with both configured TTL values.
3. Before `server.listen`, `src/server.ts` awaits `bootstrapInitialAdmin`. Failures abort startup; sensitive fields are redacted.
4. Serializable count-and-create protects initial provisioning. Concurrent initialization can still surface a serialization conflict; verify this before enabling multiple startup replicas.

## HTTP contract

The root application mounts `createAuthRouter` at `/api/v1/auth`. Controllers return the project's `{ data }` shape:

| Endpoint | Behavior | Current response status |
|---|---|---:|
| `POST /login` | Zod-validates email/password; issues user summary and access/refresh tokens | 200 |
| `POST /refresh` | Validates and rotates a refresh token | 200; invalid/reused is 401 |
| `POST /logout` | Revokes the submitted refresh token; returns `{ data: { loggedOut: true } }` | 200 |
| `GET /me` | Requires verified bearer identity; returns public user summary only | 200; missing/invalid identity is 401 |

Validation errors use the existing `ValidationError`; authentication and authorization use existing `AppError` subclasses and the shared five-field error envelope. No public registration endpoint is provided.

## Roles and policies

`AuthActor` is a plain `{ userId, role }` object, where authenticated roles are `contributor`, `verifier`, or `admin`; Public is represented by no actor. Bearer middleware verifies the token and looks up the active user in the repository, so client-supplied role/owner fields are not used to establish identity.

Policies in `src/modules/auth/authorization.policies.ts` cover published/non-deleted reads, proposal submission, own-pending edits, review of another user's pending proposal, mandatory nonblank rejection reason, soft-delete, restore, Admin-only role management, and validated Source creation. Admins cannot review their own proposals. Source validation/publishing does not approve claims that cite that Source.

The domain services enforce proposal ownership, self-review prevention, rejection reasons, status transitions, and soft-delete policy; the Prisma adapters persist review notes and audit changes transactionally. Revisions are separate proposals. Population and Historical Event records and submission routes exist. Route/service integration is covered by the lifecycle spec, which passed in the isolated PostgreSQL suite.

## User role management

The root application mounts `createUserRoleRouter` at `/api/v1/users`. The endpoint is `PATCH /api/v1/users/{id}/role`.

Request:

```json
{ "role": "contributor" }
```

`role` must be one of `contributor`, `verifier`, or `admin`. `Public` has no persisted user account and cannot be assigned. A successful response is `200` with `{ "data": { "id": "...", "email": "...", "role": "..." } }`; password hashes and refresh-token data are never selected for this response. Invalid body/role/ID returns `400`, unauthenticated callers receive `401`, non-Admins receive `403`, a missing target returns `404`, and a last-Admin or serialization conflict returns `409`.

The route authenticates from the bearer token and derives the actor from the active database user. It reuses `canManageRoles`; the service independently applies the same policy. Client-supplied actor IDs/roles do not establish authorization. Admin self-role changes are forbidden. A role update cannot leave zero active Admins. The repository checks this within a Serializable transaction and writes the role change and `AuditLog` entry atomically. Concurrent serialization conflicts fail safely with `409`.

The API contract and self/last-Admin behavior are covered by unit-level tests. Role-management transaction behavior is not covered by PostgreSQL integration tests in this repository.

## CORS and rate limiting

The existing root app applies `CORS_ORIGINS` through `container.config.corsOrigins`; the standalone CORS middleware also accepts an explicit allowlist. No wildcard origin is introduced.

`createRateLimiters({ windowMs, generalLimit, authenticationLimit })` returns reusable middleware with standard headers, 429 `RateLimitedError`, and Express's default client IP. Tests verify the configured 100-request general and 10-request auth thresholds. The root app mounts the general limiter globally, and the auth router applies its auth limiter to all four auth routes. No forwarded-header trust is configured; do not enable it without an explicit proxy topology.

The general limiter is mounted globally; auth requests also pass through the
router's stricter limiter. The root app preserves the configured CORS allowlist.

## Database constraints and concurrency

`AppUser.email` is unique and `RefreshToken.userId` has a Prisma relation to `AppUser`. `RefreshToken.tokenHash` is not unique, so lookup uses `findFirst`; database-enforced token-hash uniqueness is absent. `replacedBy` is a nullable scalar without a self-referencing relation/FK. Ask the database owner to review this minimal Prisma shape after checking existing rows for duplicate hashes and orphaned replacement IDs:

```prisma
tokenHash String @unique @map("token_hash")
replacedBy BigInt? @unique @map("replaced_by")
replacement RefreshToken? @relation("RefreshTokenRotation", fields: [replacedBy], references: [id], onDelete: SetNull)
replacedFrom RefreshToken? @relation("RefreshTokenRotation")
```

The corresponding migration needs a unique index on `token_hash` and a nullable self-FK on `replaced_by` (plus its unique index for the one-to-one relation). The schema owner must validate data and approve this migration; no schema or migration change is included here.

Rotation uses Serializable isolation and conditional revocation before creating the successor. A serialization conflict (`P2034`) is treated as reuse and triggers revocation of active tokens. This logic has only fake-repository/unit coverage so far; it has not been exercised against concurrent PostgreSQL transactions or rollback failures.

## Configuration and secret handling

Expected deployment variables include `JWT_SECRET` (at least 32 characters), `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`, `CORS_ORIGINS`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX=100`, `AUTH_RATE_LIMIT_MAX=10`, and the required admin bootstrap pair. Defaults for token lifetimes are 15 minutes and seven days. Keep `.env` local; `.env.example` contains placeholders only. Inject production secrets via deployment configuration. Never include secret values in logs or documentation.

Production configuration rejects the documented example credentials, missing
database credentials, invalid CORS origins, and invalid token lifetimes. Use
unique generated credentials. The startup error reports invalid environment
variable names. Request logs exclude headers and query strings, and malformed
JSON responses never include the parser's captured body.

## Tests and integration setup

Run unit checks with:

```sh
npm run typecheck
npm run lint
npm test
```

The HTTP lifecycle spec exercises auth login, proposal visibility, unauthorized
and self-review rejection, independent verifier approval, audit metadata,
soft-delete, and restore against PostgreSQL. All 58 isolated integration specs
passed against `127.0.0.1:55434`. Refresh-token persistence, concurrent
rotation, and rollback scenarios remain untested. Do not point integration
commands at the local `.env` database.

The integration suite validates `TEST_DATABASE_URL` and only accepts the dedicated `qaryati_test` service at `127.0.0.1:55434`; it copies that URL into `DATABASE_URL` for Prisma. The `auth-persistence.spec.ts` suite exercises hashed persistence and expiry, rotation and links, logout, expiry, account-wide replay revocation, role/active-account checks, overlapping PostgreSQL rotations, and rollback after PostgreSQL rejects the replacement insert. Fixture cleanup must target only IDs created by a test. `jasmine.integration.json` uses the CommonJS loader so TypeScript specs run through the registered `ts-node` hook.

Normal HTTP request-completion logging is mounted through `pino-http` after request-ID context is established. Trusted-proxy decisions and PostgreSQL-backed refresh-token tests remain outstanding.