# ADR-0002: Monolithic Layered Architecture

- **Status** Accepted
- **Date** 2026-11-29
- **Related decisions** [System architecture (#7)](../team-decisions.md#7--system-architecture) and [shared code placement (#8)](../team-decisions.md#8--shared-code-placement)

## Context

Four students need to build related domains in parallel without the operational cost of distributed services.

## Decision

Use one deployable modular monolith. Routes call controllers, controllers validate HTTP input and call services, and services depend on repository interfaces. Prisma implementations handle persistence and map database types to plain application values. The composition root in `src/container.ts` wires these layers.

## Alternatives considered

Microservices would add deployment, networking, and consistency overhead without helping the project goals. A single unstructured application would make ownership and testing boundaries unclear.

## Consequences

One process and one database simplify deployment and allow changes that span domains to share a transaction. Modules share the process lifecycle and deploy together. Code review preserves module and layer boundaries as more services are wired into the application.
