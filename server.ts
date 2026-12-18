import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { AppError } from './server/errors.ts';
import { attachRealtimeServer } from './server/realtime.ts';
import authRouter from './server/routes/auth.ts';
import catalogRouter from './server/routes/catalog.ts';
import communityRouter from './server/routes/community.ts';
import ordersRouter, { verifyTokenHandler } from './server/routes/orders.ts';
import walletCardRouter from './server/routes/walletCard.ts';
import { requireAuth, requirePermission, resolveAuthToken } from './src/middleware/auth.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env['PORT'] || 3000);
const IS_PROD = process.env['NODE_ENV'] === 'production';

async function bootstrap() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Lightweight health endpoint (no DB probe on startup)
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'namma-canteen' });
  });

  // Versioned REST API (Track A / Track B compatible paths)
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/orders', ordersRouter);
  app.post('/api/v1/tokens/verify', requireAuth, requirePermission('ORDER_STATUS'), verifyTokenHandler);
  app.use('/api/v1', walletCardRouter);
  app.use('/api/v1', catalogRouter);
  app.use('/api/v1', communityRouter);

  // Unknown API routes return clean JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ code: 'INVALID_INPUT', message: 'API endpoint not found.' });
  });

  // Sanitized error handler (never expose SQL errors or stack traces to clients)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.status).json({
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      });
      return;
    }

    const pgErr = err as { code?: string; message?: string };
    if (pgErr && typeof pgErr.code === 'string') {
      console.error('Database error:', pgErr.code, pgErr.message);
      if (pgErr.code === '23505') {
        res.status(409).json({
          code: 'DUPLICATE_ORDER',
          message: 'A conflicting record already exists.',
        });
        return;
      }
      if (pgErr.code === '23503' || pgErr.code === '22P02') {
        res.status(400).json({
          code: 'INVALID_INPUT',
          message: 'The submitted reference or value is invalid.',
        });
        return;
      }
    } else {
      console.error('Unhandled server error:', err);
    }

    res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong while processing your request. Please try again.',
    });
  });

  const httpServer = http.createServer(app);
  attachRealtimeServer(httpServer, resolveAuthToken);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Namma Canteen server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
