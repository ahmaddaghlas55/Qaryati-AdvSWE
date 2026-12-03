# Domain write and review workflows

The root application mounts the submission, verification, and soft-delete/
restore HTTP routes under `/api/v1`. Controllers derive the actor from the
mounted authentication middleware; services independently enforce ownership,
roles, status transitions, and self-review prevention.

## Actor contract

Domain services accept this local contract and an injectable authorization port:

```ts
interface AuthActor {
  userId: string;
  role: 'contributor' | 'verifier' | 'admin';
}
```

`userId` is a decimal string to preserve PostgreSQL `BIGINT` precision. The
default role authorization permits all authenticated roles to submit, only
Verifiers/Admins to review or remove/restore, and the service independently
rejects self-review. Integrators may inject an additional authorization port;
they should map their authenticated identity into this contract without making
the domain service depend on JWT code.

Every mutating service call requires a non-empty `requestId`. Repositories write
the business change and its audit row in the same `UnitOfWork` transaction.
Audits contain actor, action, entity, before/after snapshots, timestamp, and
request ID. The existing database append-only triggers are retained.

## Data contracts

- New village, village-name, population, and historical-event contributions start
  as `proposed`. Public visibility remains governed by the existing read queries.
- Population values are non-negative integers. `referenceDate` is an ISO
  `YYYY-MM-DD` value, and its year cannot be in the future. Population records
  require a source. The database deliberately has no unique constraint on
  village/year: records from different sources remain separate. Different
  values for the same village/year from different sources mark both active
  records with `isConflict`.
- Historical events require a village, source, title, event date, and date
  precision. **PROPOSED:** the event description is nullable and precision
  defaults to `year`; the course guide does not state nullability/defaults.
- Village and village-name sources remain optional, matching the guide's common
  fact-table contract. Population and historical-event sources are required.
- A revision to a verified record is a new proposal referencing the verified
  record. Approval atomically marks the old fact `superseded` and the proposal
  `verified`. Rejected records are retained; a re-submission is a separate
  proposal. Editing one's own active proposed row is audited in place.
- The database enforces one non-deleted verified village per slug with a
  PostgreSQL partial unique index. Proposed rows may reuse a slug so they can be
  reviewed without displacing the current public version. The Prisma model
  retains a normal slug index; the partial unique constraint is maintained by
  the SQL migration because Prisma schema syntax cannot express its predicate.
- Sources have no review status: validated metadata is created immediately.
  Creating a source does not verify claims that cite it.

### Revision ordering and inherited facts

Approval locks the candidate and its predecessor, supersedes the active
predecessor, and then publishes the candidate. Both audit entries are part of the
same transaction. An occupied key or a competing promotion rolls the transaction
back and returns a conflict. Re-verifying a disputed fact that was previously
published records the re-verification without superseding the predecessor again.

Public reads resolve linked facts from the current village and its non-deleted,
superseded predecessors. This keeps the original fact IDs and source references.
Current official names and the primary location prefer the closest village
version. Histories retain the facts permitted by their existing visibility
rules. Slug-based submissions prefer the active verified village and may target
a pending village when there is no published one.

Name and historical-event proposals can replace facts from the same village
lineage. Creation and editing reject a cross-village link. Verification rechecks
the lineage before changing predecessor state, including links from older data.

Population create and edit validate dates and check same-year, same-source
duplicates within the village's published lineage. Disagreement flags already
recorded for historical review are retained. A new disagreement and its audit
records are committed with the corresponding write.

## Service entry points

HTTP proposal endpoints are `POST /api/v1/villages`,
`POST /api/v1/villages/:slug/names`, `POST /api/v1/villages/:slug/population`,
and `POST /api/v1/villages/:slug/events`. Review uses
`POST /api/v1/:resource/:id/review`; removal and restoration use the
`/api/v1/submissions/:resource/:id` routes. Proposal creation returns `201`,
review and restore return `200`, removal returns `204`, and public detail
returns `404` while a village is unverified or soft-deleted.

- `SubmissionsService.proposeVillage(input, actor, requestId)`
- `SubmissionsService.proposeVillageName(input, actor, requestId)`
- `SubmissionsService.proposePopulation(input, actor, requestId)`
- `SubmissionsService.proposeHistoricalEvent(input, actor, requestId)`
- `SubmissionsService.updateOwnPending(kind, id, input, actor, requestId)`
- `SubmissionsService.approve(kind, id, actor, requestId, note?)`
- `SubmissionsService.reject(kind, id, actor, requestId, reason)`
- `SubmissionsService.dispute(kind, id, actor, requestId, note?)`
- `SubmissionsService.remove(kind, id, actor, requestId)` /
  `restore(kind, id, actor, requestId)`
- `SourceCreationService.create(input, actor, requestId)`

All service methods are directly callable in unit tests with fake repositories
and actors. Public read APIs for population/events and adding geocoding to
village detail remain outstanding. The HTTP proposal/review/audit/removal
lifecycle spec passed in the isolated PostgreSQL integration suite (58 specs,
0 failures).

## Geocoding

The Nominatim adapter uses the existing `Cache` abstraction with a separate
24-hour TTL, a process-wide serial throttle, a four-second end-to-end budget, and
no retries. It returns an empty result on expected provider failures and reports
the fallback reason through an injected handler. Unit tests use mocked HTTP and
never contact the public service.

The [official Nominatim Usage Policy](https://operations.osmfoundation.org/policies/nominatim/)
requires an identifying user agent and caching and limits public-service use to
one request per second. Its public service must not be called directly from
multiple machines. Multi-instance hosting therefore needs a compliant
single-machine outbound arrangement or a different provider. Replace the
placeholder contact in `.env.example` before any real deployment.

## Database setup

Apply the additive migration only to an isolated development/test PostgreSQL
database, after confirming the selected `DATABASE_URL` is not production or a
teammate's database:

```sh
npx prisma migrate deploy
npx prisma generate
```

Do not use `prisma migrate reset`. The migration creates Population/Event tables,
their source/user/village foreign keys and query-backed indexes, status/date
precision checks, and the verified-village slug index. It does not alter the
append-only audit trigger or add `Governorate.updatedAt`.
