import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { apiHandler } from './server/handler.mjs';

// Mounts the JioSaavn /api routes inside Vite, so `npm run dev` is the only
// thing to start while developing. Production uses server/index.mjs.
const saavnApi = {
  name: 'aura-saavn-api',
  configureServer(server) {
    server.middlewares.use(apiHandler);
  },
  configurePreviewServer(server) {
    server.middlewares.use(apiHandler);
  },
};

export default defineConfig({
  plugins: [react(), saavnApi],
  server: {
    port: 5174,
  },
});
