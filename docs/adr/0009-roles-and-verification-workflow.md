# ADR-0009: Roles and verification workflow

- **Status:** Accepted
- **Date:** 2026-11-27
- **Deciders:** Qaryati team
- **Related decisions:** #11, #12, #13, #14

## Context

The API needs a clear separation between public reads, community submissions,
independent review, and administration. Unreviewed facts must not appear in
public reads, and review/removal must leave an audit trail.

## Decision

- Support anonymous access and persisted contributor, verifier, and admin roles.
- Authenticated users may submit; only verifiers/admins may review, remove, or restore.
- Reviewers cannot review their own submissions; only verified facts are public.
- Sources are created after validation and do not verify claims that cite them.
- Record business mutations and audit rows in the same transaction.

## Alternatives considered

An admin-only removal policy was considered but rejected in favor of allowing
both verifier and admin roles to remove and restore records. Public is not a
persisted role.

## Consequences

Domain services enforce authorization independently of route middleware.
Proposals preserve history rather than overwriting verified facts. Route-level
role checks provide early rejection, while the service layer remains the
authoritative policy boundary.

## Implementation status

Authentication, submissions, verification, and removal/restore routes are
mounted. Unit tests cover authorization and self-review rules; database-backed
review/audit tests exist. The authenticated HTTP lifecycle integration spec
passed against the isolated PostgreSQL service. Population and historical-event
modules exist; public read coverage remains documented separately.

## Open questions

- Confirm whether admin bootstrap should be mandatory for every deployment profile.
- Verify authorization and transaction behavior for each resource in PostgreSQL tests.
