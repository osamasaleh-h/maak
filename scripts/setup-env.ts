/** Creates .env from .env.example with random local passwords. Never overwrites an existing file. */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

if (existsSync('.env')) {
  console.log('.env already exists; nothing changed.');
  process.exit(0);
}
const secret = (bytes: number) => randomBytes(bytes).toString('hex');
const databasePassword = secret(16);
const env = readFileSync('.env.example', 'utf8')
  .replace('POSTGRES_PASSWORD=change-me', `POSTGRES_PASSWORD=${databasePassword}`)
  .replaceAll('tawari:change-me@', `tawari:${databasePassword}@`)
  .replace('DEMO_NURSE_PASSWORD=change-me', `DEMO_NURSE_PASSWORD=${secret(5)}`)
  .replace('DEMO_ADMIN_PASSWORD=change-me', `DEMO_ADMIN_PASSWORD=${secret(5)}`);
writeFileSync('.env', env);
console.log('Created .env. The demo staff usernames and passwords are at the bottom of that file.');
