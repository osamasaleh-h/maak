import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { z } from 'zod';

if (existsSync('.env')) process.loadEnvFile('.env');

const flag = z.enum(['true', 'false']).default('false').transform((v) => v === 'true');
export const envSchema = z
  .object({
    DATABASE_URL: z.string().min(1),
    TEST_DATABASE_URL: z.string().optional(),
    PORT: z.coerce.number().int().default(3000),
    APP_BASE_URL: z.union([z.literal(''), z.url()]).default(''),
    COOKIE_SECURE: flag,
    /** A demonstration setting that each hospital must approve, not a clinical deadline. */
    REPORT_REMINDER_SECONDS: z.coerce.number().int().min(10).max(3_600).default(120),
    DEMO_MODE: flag,
    DEMO_NURSE_USERNAME: z.string().default('nurse'),
    DEMO_NURSE_PASSWORD: z.string().optional(),
    DEMO_ADMIN_USERNAME: z.string().default('admin'),
    DEMO_ADMIN_PASSWORD: z.string().optional(),
  });
const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // Names only: values may be secrets.
  const names = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
  throw new Error(`Missing or invalid environment variables: ${names}. Run "npm run setup" to create .env.`);
}
const env = parsed.data;

const isTest = Boolean(process.env.VITEST);
if (isTest && (!env.TEST_DATABASE_URL || env.TEST_DATABASE_URL === env.DATABASE_URL)) {
  throw new Error('Tests erase their database: TEST_DATABASE_URL must be set and differ from DATABASE_URL.');
}

/** This computer's address on the local network, skipping Docker, WSL and VM adapters. */
function detectLanAddress(): string | null {
  const candidates = Object.entries(networkInterfaces())
    .filter(([name]) => !/vethernet|wsl|docker|virtual|vmware|vbox|loopback|tailscale|zerotier/i.test(name))
    .flatMap(([name, list]) => (list ?? []).map((address) => ({ name, ...address })))
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'));
  return (candidates.find((a) => /wi-?fi|wlan|^en|^eth/i.test(a.name)) ?? candidates[0])?.address ?? null;
}

export const isDev = process.argv.includes('--dev');

export const config = {
  ...env,
  databaseUrl: isTest ? `${env.TEST_DATABASE_URL}_${process.env.VITEST_POOL_ID ?? 1}` : env.DATABASE_URL,
};

/** Looked up per call, so joining a different Wi-Fi network does not need a restart. */
export function appBaseUrl(): string {
  if (env.APP_BASE_URL) return env.APP_BASE_URL.replace(/\/+$/, '');
  return `http://${detectLanAddress() ?? 'localhost'}:${isDev ? 5173 : env.PORT}`;
}
