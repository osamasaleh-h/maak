import { existsSync } from 'node:fs';
import { createApp } from './app.ts';
import { appBaseUrl, config, isDev } from './config.ts';
import { pool } from './database/db.ts';

const server = createApp().listen(config.PORT, '0.0.0.0', (error?: Error) => {
  if (error) {
    console.error(`Could not start on port ${config.PORT}: ${error.message}`);
    process.exit(1);
  }
  const base = appBaseUrl();
  console.log(`\nTawari Bi Wodouh is running\n  On this computer: http://localhost:${isDev ? 5173 : config.PORT}\n  Phones and QR codes: ${base}`);
  if (/localhost|127\.0\.0\.1/.test(base)) console.warn('  WARNING: phones cannot open this QR address. Connect to a network or set APP_BASE_URL.');
  if (!isDev && !existsSync('dist/client')) console.warn('  WARNING: the website is not built yet. Run "npm run build" first.');
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => void pool.end().then(() => process.exit(0)));
    server.closeAllConnections();
  });
}
