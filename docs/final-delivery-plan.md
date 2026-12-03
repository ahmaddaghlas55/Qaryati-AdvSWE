# Proposed commits and pull request

The feature branch is based on `bff59a5`. This plan is for review. No changes were staged or committed.

## Proposed commits

### chore(security): update lint dependencies and ignore local credentials

Keep the ESLint migration, narrowly scoped Jasmine override, and secret hygiene review together. Verify a clean install and all three npm audit modes.

<details>
<summary>Exact paths</summary>

- `.gitignore`
- `package-lock.json`
- `package.json`

</details>

### fix(auth): harden runtime configuration and isolate auth verification

Share role definitions, validate production settings, redact request logs, and exercise the lifecycle and Compose startup in isolation. Verify unit/HTTP, PostgreSQL and Compose checks.

<details>
<summary>Exact paths</summary>

- `src/app.ts`
- `src/config/env.spec.ts`
- `src/config/env.ts`
- `src/config/index.ts`
- `src/config/token-ttl.ts`
- `src/modules/auth/auth.crypto.ts`
- `src/modules/auth/auth.repository.ts`
- `src/modules/auth/auth.schemas.ts`
- `src/modules/auth/auth.service.ts`
- `src/modules/auth/authorization.policies.ts`
- `src/server.ts`
- `src/shared/auth/auth-actor.ts`
- `src/shared/auth/authorization.ts`
- `src/shared/http/error-handler.ts`
- `src/shared/logging/logger.ts`
- `test/integration/auth-persistence.spec.ts`
- `test/operations/compose-smoke.cjs`

</details>

### fix(domain): preserve verified village lineage and atomic revisions

Publish same-key revisions atomically, keep inherited facts readable, and enforce population edit rules against the active lineage. Verify concurrency, rollback, provenance, and public contracts on PostgreSQL.

<details>
<summary>Exact paths</summary>

- `src/modules/audit/audit.routes.ts`
- `src/modules/audit/audit.schemas.ts`
- `src/modules/economy/economy.prisma-repository.ts`
- `src/modules/economy/economy.schemas.ts`
- `src/modules/geocoding/geocoding.schemas.ts`
- `src/modules/governorates/governorates.prisma-repository.ts`
- `src/modules/heritage/heritage.prisma-repository.ts`
- `src/modules/heritage/heritage.schemas.ts`
- `src/modules/history/history.prisma-repository.ts`
- `src/modules/history/history.schemas.ts`
- `src/modules/population/population.prisma-repository.ts`
- `src/modules/population/population.schemas.ts`
- `src/modules/submissions/submissions.prisma-repository.ts`
- `src/modules/submissions/submissions.routes.ts`
- `src/modules/submissions/submissions.schemas.ts`
- `src/modules/submissions/submissions.service.spec.ts`
- `src/modules/submissions/submissions.service.ts`
- `src/modules/verification/verification.prisma-repository.ts`
- `src/modules/verification/verification.routes.ts`
- `src/modules/verification/verification.schemas.ts`
- `src/modules/villages/villages.names.prisma-repository.ts`
- `src/modules/villages/villages.names.service.spec.ts`
- `src/modules/villages/villages.schemas.ts`
- `src/shared/db/village-lineage.ts`
- `src/shared/validation/village-slug.ts`
- `test/integration/domain-read.spec.ts`
- `test/integration/proposal-review-lifecycle.spec.ts`
- `test/integration/public-api.spec.ts`
- `test/integration/review-audit.spec.ts`

</details>

### perf(search): store name folds and verify read and update workloads

Measure actual pending proposal updates, strictly reconcile the PostgreSQL state, and retain sanitized run evidence. Keep previous Phase 3 results intact.

<details>
<summary>Exact paths</summary>

- `prisma/migrations/20261203160000_store_village_name_search_folds/migration.sql`
- `prisma/schema.prisma`
- `src/modules/villages/villages.prisma-repository.ts`
- `test/load/profile.cjs`
- `test/load/results/final-completion/comparison.json`
- `test/load/results/final-completion/read-after-1-metadata.json`
- `test/load/results/final-completion/read-after-1-plans.json`
- `test/load/results/final-completion/read-after-1-read-measured-process.json`
- `test/load/results/final-completion/read-after-1-read-measured-runtime.json`
- `test/load/results/final-completion/read-after-1-read-warmup-process.json`
- `test/load/results/final-completion/read-after-1-read-warmup-runtime.json`
- `test/load/results/final-completion/read-after-10-metadata.json`
- `test/load/results/final-completion/read-after-10-plans.json`
- `test/load/results/final-completion/read-after-10-read-measured-process.json`
- `test/load/results/final-completion/read-after-10-read-measured-runtime.json`
- `test/load/results/final-completion/read-after-10-read-warmup-process.json`
- `test/load/results/final-completion/read-after-10-read-warmup-runtime.json`
- `test/load/results/final-completion/read-after-11-metadata.json`
- `test/load/results/final-completion/read-after-11-plans.json`
- `test/load/results/final-completion/read-after-11-read-measured-process.json`
- `test/load/results/final-completion/read-after-11-read-measured-runtime.json`
- `test/load/results/final-completion/read-after-11-read-warmup-process.json`
- `test/load/results/final-completion/read-after-11-read-warmup-runtime.json`
- `test/load/results/final-completion/read-after-12-metadata.json`
- `test/load/results/final-completion/read-after-12-plans.json`
- `test/load/results/final-completion/read-after-12-read-measured-process.json`
- `test/load/results/final-completion/read-after-12-read-measured-runtime.json`
- `test/load/results/final-completion/read-after-12-read-warmup-process.json`
- `test/load/results/final-completion/read-after-12-read-warmup-runtime.json`
- `test/load/results/final-completion/read-after-13-metadata.json`
- `test/load/results/final-completion/read-after-13-plans.json`
- `test/load/results/final-completion/read-after-13-read-measured-process.json`
- `test/load/results/final-completion/read-after-13-read-measured-runtime.json`
- `test/load/results/final-completion/read-after-13-read-warmup-process.json`
- `test/load/results/final-completion/read-after-13-read-warmup-runtime.json`
- `test/load/results/final-completion/read-after-14-metadata.json`
- `test/load/results/final-completion/read-after-14-plans.json`
- `test/load/results/final-completion/read-after-14-read-measured-process.json`
- `test/load/results/final-completion/read-after-14-read-measured-runtime.json`
- `test/load/results/final-completion/read-after-14-read-warmup-process.json`
- `test/load/results/final-completion/read-after-14-read-warmup-runtime.json`
- `test/load/results/final-completion/read-after-15-metadata.json`
- `test/load/results/final-completion/read-after-15-plans.json`
- `test/load/results/final-completion/read-after-15-read-measured-process.json`
- `test/load/results/final-completion/read-after-15-read-measured-runtime.json`
- `test/load/results/final-completion/read-after-15-read-warmup-process.json`
- `test/load/results/final-completion/read-after-15-read-warmup-runtime.json`
- `test/load/results/final-completion/read-after-16-metadata.json`
- `test/load/results/final-completion/read-after-16-plans.json`
- `test/load/results/final-completion/read-after-16-read-measured-process.json`
- `test/load/results/final-completion/read-after-16-read-measured-runtime.json`
- `test/load/results/final-completion/read-after-16-read-warmup-process.json`
- `test/load/results/final-completion/read-after-16-read-warmup-runtime.json`
- `test/load/results/final-completion/read-after-17-metadata.json`
- `test/load/results/final-completion/read-after-17-plans.json`
- `test/load/results/final-completion/read-after-17-read-measured-process.json`
- `test/load/results/final-completion/read-after-17-read-measured-runtime.json`
- `test/load/results/final-completion/read-after-17-read-warmup-process.json`
- `test/load/results/final-completion/read-after-17-read-warmup-runtime.json`
- `test/load/results/final-completion/read-after-2-metadata.json`
- `test/load/results/final-completion/read-after-2-plans.json`
- `test/load/results/final-completion/read-after-2-read-measured-process.json`
- `test/load/results/final-completion/read-after-2-read-measured-runtime.json`
- `test/load/results/final-completion/read-after-2-read-warmup-process.json`
- `test/load/results/final-completion/read-after-2-read-warmup-runtime.json`
- `test/load/results/final-completion/read-after-3-metadata.json`
- `test/load/results/final-completion/read-after-3-plans.json`
- `test/load/results/final-completion/read-after-3-read-measured-process.json`
- `test/load/results/final-completion/read-after-3-read-measured-runtime.json`
- `test/load/results/final-completion/read-after-3-read-warmup-process.json`
- `test/load/results/final-completion/read-after-3-read-warmup-runtime.json`
- `test/load/results/final-completion/read-after-4-metadata.json`
- `test/load/results/final-completion/read-after-4-plans.json`
- `test/load/results/final-completion/read-after-4-read-measured-process.json`
- `test/load/results/final-completion/read-after-4-read-measured-runtime.json`
- `test/load/results/final-completion/read-after-4-read-warmup-process.json`
- `test/load/results/final-completion/read-after-4-read-warmup-runtime.json`
- `test/load/results/final-completion/read-after-5-metadata.json`
- `test/load/results/final-completion/read-after-5-plans.json`
- `test/load/results/final-completion/read-after-5-read-measured-process.json`
- `test/load/results/final-completion/read-after-5-read-measured-runtime.json`
- `test/load/results/final-completion/read-after-5-read-warmup-process.json`
- `test/load/results/final-completion/read-after-5-read-warmup-runtime.json`
- `test/load/results/final-completion/read-after-7-metadata.json`
- `test/load/results/final-completion/read-after-7-plans.json`
- `test/load/results/final-completion/read-after-7-read-measured-process.json`
- `test/load/results/final-completion/read-after-7-read-measured-runtime.json`
- `test/load/results/final-completion/read-after-7-read-warmup-process.json`
- `test/load/results/final-completion/read-after-7-read-warmup-runtime.json`
- `test/load/results/final-completion/read-after-8-metadata.json`
- `test/load/results/final-completion/read-after-8-plans.json`
- `test/load/results/final-completion/read-after-8-read-measured-process.json`
- `test/load/results/final-completion/read-after-8-read-measured-runtime.json`
- `test/load/results/final-completion/read-after-8-read-warmup-process.json`
- `test/load/results/final-completion/read-after-8-read-warmup-runtime.json`
- `test/load/results/final-completion/read-after-9-metadata.json`
- `test/load/results/final-completion/read-after-9-plans.json`
- `test/load/results/final-completion/read-after-9-read-measured-process.json`
- `test/load/results/final-completion/read-after-9-read-measured-runtime.json`
- `test/load/results/final-completion/read-after-9-read-warmup-process.json`
- `test/load/results/final-completion/read-after-9-read-warmup-runtime.json`
- `test/load/results/final-completion/read-before-1-metadata.json`
- `test/load/results/final-completion/read-before-1-plans.json`
- `test/load/results/final-completion/read-before-1-read-measured-process.json`
- `test/load/results/final-completion/read-before-1-read-measured-runtime.json`
- `test/load/results/final-completion/read-before-1-read-warmup-process.json`
- `test/load/results/final-completion/read-before-1-read-warmup-runtime.json`
- `test/load/results/final-completion/read-before-2-metadata.json`
- `test/load/results/final-completion/read-before-2-plans.json`
- `test/load/results/final-completion/read-before-2-read-measured-process.json`
- `test/load/results/final-completion/read-before-2-read-measured-runtime.json`
- `test/load/results/final-completion/read-before-2-read-warmup-process.json`
- `test/load/results/final-completion/read-before-2-read-warmup-runtime.json`
- `test/load/results/final-completion/read-before-3-metadata.json`
- `test/load/results/final-completion/read-before-3-plans.json`
- `test/load/results/final-completion/read-before-3-read-measured-process.json`
- `test/load/results/final-completion/read-before-3-read-measured-runtime.json`
- `test/load/results/final-completion/read-before-3-read-warmup-process.json`
- `test/load/results/final-completion/read-before-3-read-warmup-runtime.json`
- `test/load/results/final-completion/read-before-4-metadata.json`
- `test/load/results/final-completion/read-before-4-plans.json`
- `test/load/results/final-completion/read-before-4-read-measured-process.json`
- `test/load/results/final-completion/read-before-4-read-measured-runtime.json`
- `test/load/results/final-completion/read-before-4-read-warmup-process.json`
- `test/load/results/final-completion/read-before-4-read-warmup-runtime.json`
- `test/load/results/final-completion/search-closure-comparison.json`
- `test/load/results/final-completion/search-profile-1-metadata.json`
- `test/load/results/final-completion/search-profile-2-metadata.json`
- `test/load/results/final-completion/search-profile-3-metadata.json`
- `test/load/results/final-completion/search-profile-3.json`
- `test/load/results/final-completion/update-1-metadata.json`
- `test/load/results/final-completion/update-1-update-warmup-process.json`
- `test/load/results/final-completion/update-1-update-warmup-runtime.json`
- `test/load/results/final-completion/update-10-metadata.json`
- `test/load/results/final-completion/update-10-update-measured-process.json`
- `test/load/results/final-completion/update-10-update-measured-reconciliation.json`
- `test/load/results/final-completion/update-10-update-measured-runtime.json`
- `test/load/results/final-completion/update-10-update-warmup-process.json`
- `test/load/results/final-completion/update-10-update-warmup-reconciliation.json`
- `test/load/results/final-completion/update-10-update-warmup-runtime.json`
- `test/load/results/final-completion/update-11-metadata.json`
- `test/load/results/final-completion/update-11-update-measured-process.json`
- `test/load/results/final-completion/update-11-update-measured-reconciliation.json`
- `test/load/results/final-completion/update-11-update-measured-runtime.json`
- `test/load/results/final-completion/update-11-update-warmup-process.json`
- `test/load/results/final-completion/update-11-update-warmup-reconciliation.json`
- `test/load/results/final-completion/update-11-update-warmup-runtime.json`
- `test/load/results/final-completion/update-2-metadata.json`
- `test/load/results/final-completion/update-2-update-measured-process.json`
- `test/load/results/final-completion/update-2-update-measured-reconciliation.json`
- `test/load/results/final-completion/update-2-update-measured-runtime.json`
- `test/load/results/final-completion/update-2-update-warmup-process.json`
- `test/load/results/final-completion/update-2-update-warmup-reconciliation.json`
- `test/load/results/final-completion/update-2-update-warmup-runtime.json`
- `test/load/results/final-completion/update-3-metadata.json`
- `test/load/results/final-completion/update-3-update-measured-process.json`
- `test/load/results/final-completion/update-3-update-measured-reconciliation.json`
- `test/load/results/final-completion/update-3-update-measured-runtime.json`
- `test/load/results/final-completion/update-3-update-warmup-process.json`
- `test/load/results/final-completion/update-3-update-warmup-reconciliation.json`
- `test/load/results/final-completion/update-3-update-warmup-runtime.json`
- `test/load/results/final-completion/update-4-metadata.json`
- `test/load/results/final-completion/update-4-update-measured-process.json`
- `test/load/results/final-completion/update-4-update-measured-reconciliation.json`
- `test/load/results/final-completion/update-4-update-measured-runtime.json`
- `test/load/results/final-completion/update-4-update-warmup-process.json`
- `test/load/results/final-completion/update-4-update-warmup-reconciliation.json`
- `test/load/results/final-completion/update-4-update-warmup-runtime.json`
- `test/load/results/final-completion/update-5-metadata.json`
- `test/load/results/final-completion/update-5-update-measured-process.json`
- `test/load/results/final-completion/update-5-update-measured-reconciliation.json`
- `test/load/results/final-completion/update-5-update-measured-runtime.json`
- `test/load/results/final-completion/update-5-update-warmup-process.json`
- `test/load/results/final-completion/update-5-update-warmup-reconciliation.json`
- `test/load/results/final-completion/update-5-update-warmup-runtime.json`
- `test/load/results/final-completion/update-6-metadata.json`
- `test/load/results/final-completion/update-6-update-measured-process.json`
- `test/load/results/final-completion/update-6-update-measured-reconciliation.json`
- `test/load/results/final-completion/update-6-update-measured-runtime.json`
- `test/load/results/final-completion/update-6-update-warmup-process.json`
- `test/load/results/final-completion/update-6-update-warmup-reconciliation.json`
- `test/load/results/final-completion/update-6-update-warmup-runtime.json`
- `test/load/results/final-completion/update-7-metadata.json`
- `test/load/results/final-completion/update-7-update-measured-process.json`
- `test/load/results/final-completion/update-7-update-measured-reconciliation.json`
- `test/load/results/final-completion/update-7-update-measured-runtime.json`
- `test/load/results/final-completion/update-7-update-warmup-process.json`
- `test/load/results/final-completion/update-7-update-warmup-reconciliation.json`
- `test/load/results/final-completion/update-7-update-warmup-runtime.json`
- `test/load/results/final-completion/update-8-metadata.json`
- `test/load/results/final-completion/update-8-update-measured-process.json`
- `test/load/results/final-completion/update-8-update-measured-reconciliation.json`
- `test/load/results/final-completion/update-8-update-measured-runtime.json`
- `test/load/results/final-completion/update-8-update-warmup-process.json`
- `test/load/results/final-completion/update-8-update-warmup-reconciliation.json`
- `test/load/results/final-completion/update-8-update-warmup-runtime.json`
- `test/load/results/final-completion/update-9-metadata.json`
- `test/load/results/final-completion/update-9-update-measured-process.json`
- `test/load/results/final-completion/update-9-update-measured-reconciliation.json`
- `test/load/results/final-completion/update-9-update-measured-runtime.json`
- `test/load/results/final-completion/update-9-update-warmup-process.json`
- `test/load/results/final-completion/update-9-update-warmup-reconciliation.json`
- `test/load/results/final-completion/update-9-update-warmup-runtime.json`
- `test/load/run-experiment.cjs`
- `test/load/search-profile.cjs`
- `test/load/updates.k6.js`

</details>

### docs(delivery): record course traceability and verification

Reconcile the complete matrix with the specification and preserve the exact test, configuration, API and benchmark evidence. Validate the OpenAPI schema.

<details>
<summary>Exact paths</summary>

- `README.md`
- `docs/adr/0012-api-documentation-tool.md`
- `docs/api/openapi.yaml`
- `docs/architecture.md`
- `docs/auth-security.md`
- `docs/database.md`
- `docs/domain-workflows.md`
- `docs/final-delivery-plan.md`
- `docs/final-execution-checkpoint.md`
- `docs/final-requirements.md`
- `docs/final-validation.md`
- `docs/performance.md`

</details>

## Proposed pull request

**Close the Qaryati search performance gate and verify final delivery**

### Summary

- Store database-generated case folds for searchable village names and aliases. Preserve wildcard semantics, verification visibility, lineage, ordering, page totals and source provenance.
- Keep the authorization, production configuration, dependency security, PostgreSQL auth, and atomic revision fixes. Reject cross-village name and event revisions, return HTTP 400 for malformed review/audit IDs, and align the 120-character public village slug limit.
- Document the corrected submission response shapes and preserve the complete requirement and evidence trail.

### Verification

- Node 22 passed 155 unit/HTTP specs. PostgreSQL 17.11 passed 80 integration specs each after a fresh deployment and a populated upgrade. The upgrade carried 1,010 names with zero fold mismatches.
- Clean install, Prisma generate/validate, lint, typecheck, build, production-like Compose, Redocly and three npm audit modes passed. Dependency audits reported zero vulnerabilities.
- Search p95 passed in all three unchanged k6 trials at 110.96, 91.03 and 97.56 ms. The contemporary reference reached 127.86 ms. The final authenticated PATCH run reconciled 4,083 successful operations with 4,083 audit rows. Failure and success artifacts are retained.
- The official requirement matrix is 105/105 technically and locally verified. See [final validation](final-validation.md) and [performance evidence](performance.md).

### Reviewer actions

Review lineage and transaction behavior, confirm deployment sequencing for the PostgreSQL table rewrite, and run remote GitHub Actions after an authorized push. Confirm course acceptance with the instructor where applicable. Remote CI and academic acceptance are pending.
