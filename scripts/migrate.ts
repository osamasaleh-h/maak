import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { db, pool } from '../server/database/db.ts';

await migrate(db, { migrationsFolder: 'server/database/migrations' });
await pool.end();
console.log('Database is up to date.');
