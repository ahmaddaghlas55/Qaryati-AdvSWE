# ADR-0006: In-Memory LRU Caching

- **Status** Accepted
- **Date** 2026-11-29
- **Related decisions** [Caching strategy (#5)](../team-decisions.md#5--caching-strategy) and [geocoding cache (#25)](../team-decisions.md#25--geocoding-cache)

## Context

Public verified village reads, static lookups, geocoder responses, and possibly popular searches may benefit from caching, while authenticated and review data must remain fresh.

## Decision

Use an in-memory LRU behind the `Cache` interface for the agreed scope. Eligible entries are public verified data, near-static lookups, measured search hot spots, and successful geocoding results. Geocoding successes have a 24-hour TTL and use a separate TTL from the generic `CACHE_TTL_SECONDS` setting. Authenticated responses, unreviewed data, review queues, audit logs, writes, and unsuccessful geocoding lookups stay outside the cache.

## Alternatives considered

Redis provides shared cache state and adds an operational dependency. Serving every request directly gives immediate visibility of committed changes and leaves repeated database reads or provider calls on the request path.

## Consequences

Entries are process-local and disappear on restart. Service adoption requires invalidation after changes to verified facts. The existing adapter has a 500-entry capacity and accepts TTLs per entry. The container constructs it, and the mounted public read services currently query PostgreSQL directly.
