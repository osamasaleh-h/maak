/**
 * Creates .env from .env.example with random local passwords. When .env already exists, only adds the
 * variables it is missing: values already there are never changed, and no secret is printed.
 */
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const secret = (bytes: number) => randomBytes(bytes).toString('hex');
const example = readFileSync('.env.example', 'utf8').replace(/\r\n/g, '\n');

if (!existsSync('.env')) {
  const databasePassword = secret(16);
  writeFileSync('.env', example
    .replace('POSTGRES_PASSWORD=change-me', `POSTGRES_PASSWORD=${databasePassword}`)
    .replaceAll('tawari:change-me@', `tawari:${databasePassword}@`)
    .replace(/^(\w+_PASSWORD)=change-me$/gm, (_, name: string) => `${name}=${secret(5)}`));
  console.log('Created .env. The demo staff usernames and passwords are at the bottom of that file.');
} else {
  const current = parseEnv(readFileSync('.env', 'utf8'));
  /** Same server and login as the existing address, with another database name. */
  const sibling = (address: string | undefined, name: string) => {
    if (!address) return null;
    const url = new URL(address);
    url.pathname = `/${name}`;
    return url.href;
  };
  const added = Object.entries(parseEnv(example)).filter(([name]) => current[name] === undefined).map(([name, value]) => {
    const local = name === 'MULTI_DATABASE_URL' ? sibling(current.DATABASE_URL, 'tawari_multi')
      : name === 'MULTI_TEST_DATABASE_URL' ? sibling(current.TEST_DATABASE_URL ?? current.DATABASE_URL, 'tawari_multi_test')
      : value === 'change-me' ? secret(5) : value;
    return [name, local ?? value] as const;
  });
  if (added.length === 0) console.log('.env already has every variable; nothing changed.');
  else {
    appendFileSync('.env', `\n# --- Added by "npm run setup" ---\n${added.map(([name, value]) => `${name}=${value}`).join('\n')}\n`);
    console.log(`Added to .env: ${added.map(([name]) => name).join(', ')}`);
  }
}
