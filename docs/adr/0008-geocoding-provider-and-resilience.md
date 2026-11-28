# ADR-0008: Geocoding provider and resilience

- **Status:** Accepted
- **Date:** 2026-11-28
- **Deciders:** Qaryati team
- **Related decisions:** #21, #22, #23, #24, #25

## Context

Qaryati needs optional village-name geocoding while keeping the public village
read path available when an external provider is slow or unavailable. The adapter
must remain independent of provider-specific HTTP details, cache successful
results, identify the application, and respect the selected provider's usage
policy.

The official [Nominatim Usage Policy](https://operations.osmfoundation.org/policies/nominatim/)
sets an absolute maximum of one request per second, requires an identifying
`User-Agent` or `Referer`, and requires clients to cache results. Its public
service is not a suitable direct dependency for multi-machine or distributed
geocoding workloads.

## Decision

- Use OpenStreetMap Nominatim behind the `GeocodingProvider` interface.
- Use a 4,000 ms total request budget, including time waiting for the local
  throttle. Abort the HTTP request at the deadline.
- Do not automatically retry user-facing requests. On timeout, network failure,
  unsuccessful HTTP status, malformed data, or exhausted throttle budget, return
  no coordinates and let the village response proceed without enrichment.
- Serialize outbound requests through a process-wide throttle, starting at most
  one request per second. Cache successful non-empty results for 24 hours in the
  existing LRU-backed `Cache`; do not cache empty results or failures.
- Require the application to provide an identifying `User-Agent`. Replace the
  example contact in `.env.example` with a maintained project contact in each
  deployment configuration.
- Do not send direct public Nominatim traffic from multiple application
  instances. A multi-instance deployment must use a compliant single-machine
  outbound arrangement or select another provider after a team decision.

The adapter is independent and is not mounted into the village detail endpoint
by this change. Downstream consumers must also follow any applicable
OpenStreetMap attribution requirements.

## Alternatives considered

- Automatic retries: rejected for user-facing traffic to avoid request
  amplification and to follow the agreed team decision.
- Negative/error caching: rejected because transient provider failures must not
  be persisted as successful geocoding results.
- Direct multi-instance requests: rejected because process-local throttling
  cannot enforce a single-machine public-service limit.

## Consequences

Geocoding is best-effort: a provider failure is represented by an empty result,
not an application error that blocks village reads. The process-wide throttle
and LRU cache satisfy the agreed single-instance design but are not shared across
hosts. The public provider must be deliberately enabled and monitored; workloads
that exceed its policy require a different arrangement.

## Implementation status

`src/integrations/geocoding/` contains the provider interface and a Nominatim
adapter with mocked-HTTP tests. Wiring it into village detail remains integration
ticket INT-04.
