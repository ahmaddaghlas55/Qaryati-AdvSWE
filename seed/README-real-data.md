# Real-data seed

`seed/real-nablus-villages.sql` seeds 12 real localities from Nablus Governorate.
It preserves the separate fictional development fixtures in
`dev-sample-villages.sql` and `dev-sample-sources.sql`.

The source is the Palestinian Central Bureau of Statistics:
[Projected Mid-Year Population for Nablus Governorate by Locality 2017-2026](https://microdata.pcbs.gov.ps/statisticsIndicatorsTables.aspx?lang=en&table_id=698),
published 30 May 2021.

The seed uses:

- official English and Arabic locality names from the PCBS table;
- Nablus Governorate affiliation;
- PCBS 2017 projected mid-year population values;
- a stable source record;
- no invented coordinates or historical facts.

Coordinates are intentionally omitted because the selected source does not provide
verified coordinates. The script uses an existing application user as `created_by`
and never creates a placeholder account or password.

## Execution

Run against an explicitly configured disposable or development database:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f seed/real-nablus-villages.sql
```

The script is idempotent for:

- governorate slug;
- source title;
- verified village slug;
- current official Arabic and English names;
- population year/source combination.

It does not update existing rows or delete existing records.
