import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const SERVER = process.env.DUEL_SERVER ?? 'http://localhost:3001';

// Changes whenever a dictionary changes, so phones don't keep an old cached translation.
const I18N_DIR = path.resolve(__dirname, 'public/i18n');
const i18nHash = crypto.createHash('sha1');
for (const f of fs.readdirSync(I18N_DIR).sort()) i18nHash.update(fs.readFileSync(path.join(I18N_DIR, f)));
const I18N_VERSION = i18nHash.digest('hex').slice(0, 10);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { __I18N_VERSION__: JSON.stringify(I18N_VERSION) },
  server: {
    port: 5173,
    host: true, // reachable from a phone on the same Wi-Fi
    proxy: {
      '/api': SERVER,
      '/socket.io': { target: SERVER, ws: true },
    },
  },
});
