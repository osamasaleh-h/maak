import { existsSync } from 'node:fs';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

export const TEST_WORKERS = 4;

/** Creates one test database per worker if needed and brings them up to date. */
export default async function setup() {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const { MULTI_DATABASE_URL: DATABASE_URL, MULTI_TEST_DATABASE_URL: TEST_DATABASE_URL } = process.env;
  if (!DATABASE_URL || !TEST_DATABASE_URL) throw new Error('Set MULTI_DATABASE_URL and MULTI_TEST_DATABASE_URL in .env');
  const name = new URL(TEST_DATABASE_URL).pathname.slice(1);
  if (!/^\w*test\w*$/.test(name)) throw new Error('MULTI_TEST_DATABASE_URL must name a database containing "test"');

  const main = new pg.Client({ connectionString: DATABASE_URL });
  await main.connect();
  const names = Array.from({ length: TEST_WORKERS }, (_, i) => `${name}_${i + 1}`);
  for (const database of names) {
    const { rowCount } = await main.query('select 1 from pg_database where datname = $1', [database]);
    if (!rowCount) await main.query(`create database "${database}"`);
  }
  await main.end();

  await Promise.all(
    names.map(async (database) => {
      const url = new URL(TEST_DATABASE_URL);
      url.pathname = `/${database}`;
      const test = new pg.Client({ connectionString: url.href });
      await test.connect();
      await migrate(drizzle(test), { migrationsFolder: 'server/database/migrations' });
      await test.end();
    }),
  );
}
