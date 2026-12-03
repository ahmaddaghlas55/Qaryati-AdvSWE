require('ts-node/register');
const { PrismaClient } = require('@prisma/client');
const { PrismaVillageRepository } = require('/app/dist/modules/villages/villages.prisma-repository.js');
const { configureTestEnvironment } = require('../integration/database');

async function main() {
  configureTestEnvironment();
  const prisma = new PrismaClient({ log: [{ level: 'query', emit: 'event' }] });
  const queries = [];
  const findings = {};
  prisma.$on('query', ({ query, params }) => {
    if (/^\s*(SELECT|WITH)\b/.test(query)) queries.push({ query, params: JSON.parse(params) });
  });
  try {
    for (const [route, criteria] of Object.entries({
      list: { skip: 7980 },
      filter: { skip: 480, governorateSlug: 'fixture-north', sort: 'updatedAt', order: 'desc' },
      search: { skip: 480, search: 'Synthetic Village' },
    })) {
      queries.length = 0;
      const result = await new PrismaVillageRepository(prisma).findPage({
        status: 'verified', sort: 'slug', order: 'asc', take: 20, ...criteria,
      });
      const [count, page] = queries;
      if (queries.length !== 2) throw new Error('Expected count and page SQL for ' + route);
      findings[route] = { criteria, totalItems: result.totalItems, returned: result.items.length };
      for (const [kind, { query, params }] of Object.entries({ count, page })) {
        const [row] = await prisma.$queryRawUnsafe(
          'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ' + query, ...params,
        );
        findings[route][kind] = { query: query.trim(), params, plan: row['QUERY PLAN'][0] };
      }
    }
    console.log(JSON.stringify(findings));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('Could not profile the benchmark read queries:', error.message.replace(/postgresql:\/\/\S+/g, '[database URL]'));
  process.exitCode = 1;
});
