import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import apiRouter from './server/routes/api.ts';
import { getSqlPool, startSqlKeepAliveMonitor } from './server/db.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Body parsing for API payloads (Excel imports / Seal signatures)
  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));

  // Mount SQL Server API routes
  app.use('/api', apiRouter);

  // Return JSON 404 for unknown /api routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'API endpoint not found' });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Attempt background connection & schema initialization on startup (non-blocking)
  getSqlPool()
    .then((pool) => {
      if (pool) {
        console.log('[SQL Server] Connected and schema verified.');
      } else {
        console.log('[SQL Server] Not configured or unreachable; running with local browser storage fallback.');
      }
    })
    .catch(() => {
      console.log('[SQL Server] Connection pending; running with local browser storage fallback.');
    });

  // Keep SQL Server connection alive and auto-reconnect if dropped
  startSqlKeepAliveMonitor(30000);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
