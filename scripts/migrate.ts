import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { config } from '../server/config.ts';
import { db, pool } from '../server/database/db.ts';

/** Docker creates only the first database, so a new installation makes this one here. */
async function createDatabaseIfMissing() {
  const url = new URL(config.databaseUrl);
  const name = url.pathname.slice(1);
  url.pathname = '/postgres';
  const main = new pg.Client({ connectionString: url.href });
  await main.connect();
  const { rowCount } = await main.query('select 1 from pg_database where datname = $1', [name]);
  if (!rowCount) await main.query(`create database ${main.escapeIdentifier(name)}`);
  await main.end();
  return name;
}

const name = await createDatabaseIfMissing();
await migrate(db, { migrationsFolder: 'server/database/migrations' });
await pool.end();
console.log(`Database "${name}" is up to date.`);
