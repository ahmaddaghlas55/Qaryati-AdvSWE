# ADR-0007: Public Historical Name Visibility

- **Status** Accepted
- **Date** 2026-11-29
- **Related decisions** [Public historical-name visibility (#15)](../team-decisions.md#15--public-historical-name-visibility) and [removal and restoration (#14)](../team-decisions.md#14--removal-and-restoration)

## Context

Village names can represent current names and historical versions. Readers need access to approved historical names, including names replaced by newer records.

## Decision

Public name history shows names with status `verified` or `superseded` and excludes soft-deleted rows. Proposed, disputed and rejected names remain hidden. The village itself must be verified and visible.

## Alternatives considered

Showing only verified names would omit names that were approved and later superseded. Showing all versions would expose unreviewed or rejected claims.

## Consequences

The history query retains approved versions for public historical context. The current-names endpoint returns verified current names, and the village summary and detail use verified current official names for display. Repository predicates and integration fixtures enforce those separate views.
