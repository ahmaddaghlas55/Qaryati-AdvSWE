# Real-data seed limitation

The existing `dev-sample-villages.sql` and `dev-sample-sources.sql` fixtures are
fictional and remain useful for local and automated testing. They must not be
presented as sourced historical facts.

No credible 10–20-village real-data seed could be prepared without a verified
external source table and administrative coordinates. At this implementation
stage, adding real records would require manual validation of:

- official Palestinian Arabic and English names;
- governorate affiliation;
- reliable population references and years;
- coordinates and geographic descriptions;
- source title, publisher, year, and URL.

Until those sources are checked, do not replace or overwrite the fictional seed
records. The seed process may remain reproducible for development fixtures, and
no invented population or historical values have been added.
