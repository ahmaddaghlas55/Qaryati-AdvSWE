const fs = require('node:fs');
const path = require('node:path');

const results = path.join(__dirname, 'results', 'final-completion');

function searchProbe(psql, profile, run) {
  const sample = profile.search.combined;
  if (!sample) throw new Error('Use an image with the combined search SQL');
  const inputs = [sample.params, sample.params.map((value) => value === '%Synthetic Village%' ? '%Historic Quarter 01000%' : value)];
  const original = sample.query;
  const folded = original.replace(/(\b(?:vn_search\.(?:value_normalized|value)|v\.(?:slug|municipality))) ILIKE (\$\d+)/g,
    'lower($1) LIKE lower($2)');
  if (folded === original) throw new Error('Could not find ILIKE predicates');
  const stored = folded
    .replace(/lower\(vn_search\.value\)/g, 'vn_search.search_value')
    .replace(/lower\(vn_search\.value_normalized\)/g, 'vn_search.search_value_normalized');
  const position = (sql) => sql.replace(/(lower\([^()]+\)|vn_search\.search_value(?:_normalized)?) LIKE lower\((\$\d+)\)/g, 'strpos($1, lower($2)) > 0');
  const output = { locale: psql("SELECT pg_encoding_to_char(encoding), datcollate, datctype FROM pg_database WHERE datname = current_database()"), samples: [] };

  function samplePlan(mode, sql, input, runIndex) {
    // Values come from profile.cjs and the fixed diagnostic patterns above.
    const params = mode.includes('position') ? input.map((x) => typeof x === 'string' && x.startsWith('%') ? x.slice(1, -1) : x) : input;
    const expanded = sql.replace(/\$(\d+)\b/g, (_, n) => {
      const value = params[Number(n) - 1];
      if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
      if (typeof value === 'string') return "'" + value.replace(/'/g, "''") + "'";
      throw new Error('Unexpected profile parameter');
    });
    const plan = JSON.parse(psql('SET jit = off; EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ' + expanded))[0];
    output.samples.push({ mode, runIndex, search: input.includes('%Synthetic Village%') ? 'broad' : 'selective', plan });
  }

  for (let i = 0; i < 3; i++) for (const input of inputs) {
    samplePlan('ilike', original, input, i);
    samplePlan('explicit-fold', folded, input, i);
    samplePlan('position-fold', position(folded), input, i);
  }
  psql(`ALTER TABLE village_names
    ADD COLUMN search_value TEXT GENERATED ALWAYS AS (lower(value)) STORED,
    ADD COLUMN search_value_normalized TEXT GENERATED ALWAYS AS (lower(value_normalized)) STORED;
    ANALYZE village_names;`);
  for (let i = 0; i < 3; i++) for (const input of inputs) {
    samplePlan('stored-fold', stored, input, i);
    samplePlan('position-stored', position(stored), input, i);
  }
  psql(`CREATE EXTENSION IF NOT EXISTS pg_trgm;
    CREATE INDEX probe_names_trgm ON village_names USING gin
    (search_value gin_trgm_ops, search_value_normalized gin_trgm_ops)
    WHERE deleted_at IS NULL AND status IN ('verified', 'superseded');
    ANALYZE village_names;`);
  for (let i = 0; i < 3; i++) for (const input of inputs) samplePlan('stored-fold-trigram', stored, input, i);

  fs.writeFileSync(path.join(results, run + '.json'), JSON.stringify(output, null, 2) + '\n', { flag: 'wx' });
}

module.exports = { searchProbe };
