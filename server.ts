import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import 'dotenv/config';

import app from './server/app.ts';
import { ensureInitialized, getDbMode } from './server/database.ts';

const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  if (getDbMode() !== 'missing') {
    await ensureInitialized();
  }

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`TUYEN DUNG HR - CND running on http://0.0.0.0:${port} (db: ${getDbMode()})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
