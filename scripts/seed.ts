import { config } from '../server/config.ts';
import { pool } from '../server/database/db.ts';
import { resetDemoData, seedStaff } from '../server/services/demo.service.ts';

if (!config.DEMO_MODE) throw new Error('Seeding erases all visits, so it only runs when DEMO_MODE=true in .env');
await seedStaff();
await resetDemoData(null);
await pool.end();
console.log('Fictional demo data is ready. Staff passwords are in .env.');
