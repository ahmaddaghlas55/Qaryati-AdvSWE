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
      const combined = route === 'search' && queries.length === 1;
      if (!combined && queries.length !== 2) {
        throw new Error('Expected a combined search query or separate count and page SQL for ' + route);
      }
      const [count, page] = queries;
      const statements = combined ? { combined: count } : { count, page };
      findings[route] = { criteria, totalItems: result.totalItems, returned: result.items.length };
      for (const [kind, { query, params }] of Object.entries(statements)) {
        const explain = (client) => client.$queryRawUnsafe(
          'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ' + query, ...params,
        );
        const [row] = combined ? await prisma.$transaction(async (transaction) => {
          await transaction.$executeRaw`SET LOCAL jit = off`;
          return explain(transaction);
        }) : await explain(prisma);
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
