# ADR-0010: Authentication tokens and hashing

- **Status:** Accepted
- **Date:** 2026-11-27
- **Deciders:** Qaryati team
- **Related decisions:** #2, #3

## Context

The API needs authenticated contribution and review workflows, password
protection, and revocable sessions. The team selected bcrypt and short-lived
JWT access tokens with rotating refresh tokens; actual behavior must remain
covered by tests rather than inferred from configuration alone.

## Decision

- Hash passwords with bcrypt cost 12.
- Sign HS256 access JWTs using the configured secret and `JWT_ACCESS_TTL` (15m by default).
- Rotate opaque 32-byte refresh tokens; persist only SHA-256 hashes and use `JWT_REFRESH_TTL` (7d by default).
- Revoke refresh tokens on logout and revoke active sessions when a token is replayed.
- Do not provide public signup; bootstrap the first admin from validated environment configuration.

## Alternatives considered

Argon2id was considered in the starter guide, but bcrypt was selected for the
existing dependency and implementation. Persisted opaque refresh tokens allow
rotation and revocation, unlike a stateless refresh JWT.

## Consequences

Access tokens remain stateless and cannot be individually revoked before
expiry; authentication reloads the active user and role from PostgreSQL on
each request. Refresh tokens require transactional persistence. Token duration
configuration accepts integer seconds, minutes, hours, or days and is validated
when auth is constructed.

## Implementation status

Auth endpoints are mounted under `/api/v1/auth`; role management is mounted
under `/api/v1/users`. Unit tests cover hashing, token validation, refresh
rotation/replay, logout, and configured non-default TTLs. PostgreSQL-backed auth
concurrency and rollback behavior remain unverified. The isolated HTTP
proposal/review integration workflow passed. Normal HTTP request
completion logging is mounted through `pino-http` with request ID context.

## Open questions

- Add isolated PostgreSQL tests for bootstrap, refresh rotation, concurrent reuse, and rollback.
- Review refresh-token hash uniqueness with the database owner before any migration.
