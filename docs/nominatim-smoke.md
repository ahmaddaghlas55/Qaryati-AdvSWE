# Nominatim live smoke verification

Date: 30 November 2026.

A single controlled live request was sent to Nominatim for `Beita, Palestine`,
restricted to Palestine and `limit=1`.

Result:

- The provider endpoint returned valid JSON.
- The result was `[]`; no unverified coordinate was returned.
- The application/provider fallback contract remains valid: no result is not
  cached and no coordinates are exposed for automatic overwrite.
- The live request was not repeated and no bulk or load testing was performed.

Unit tests continue to verify successful response mapping, cache TTL, timeout,
throttling, invalid input, provider failure, and no-retry behavior.
