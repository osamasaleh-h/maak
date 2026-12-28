import { pool } from '../server/database/db.ts';
import { addDemoHospitals } from '../server/services/demo.service.ts';

/** Safe on a database in use: only adds what is missing, and never touches existing visits or passwords. */
const added = await addDemoHospitals();
await pool.end();
console.log(added.length ? `Added: ${added.join(', ')}. Sign-in details are in .env.` : 'Nothing to add.');
