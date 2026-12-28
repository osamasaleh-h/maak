import { config } from '../server/config.ts';
import { pool } from '../server/database/db.ts';
import { seedEverything } from '../server/services/demo.service.ts';

if (!config.DEMO_MODE) throw new Error('Seeding erases the visits of both demo hospitals, so it only runs when DEMO_MODE=true in .env');
await seedEverything();
await pool.end();
console.log('Fictional demo data is ready in both hospitals. Staff passwords are in .env.');
