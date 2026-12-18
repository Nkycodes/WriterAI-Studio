import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import { getAllowedOrigins, getEnv } from './config/env.js';
import authRoutes from './routes/auth.js';
import chaptersRoutes from './routes/chapters.js';
import projectsRoutes from './routes/projects.js';
import workspaceRoutes from './routes/workspace.js';

const DEPLOYED_FRONTEND_ORIGINS = ['https://writer-ai-studio.vercel.app'];

export function createApp() {
  const env = getEnv();
  const allowedOrigins = Array.from(
    new Set([...getAllowedOrigins(env.FRONTEND_URL), ...DEPLOYED_FRONTEND_ORIGINS])
  );

  const app = express();

  const corsOptions: cors.CorsOptions = {
    origin(origin, callback) {
      // Allow requests with no Origin header (e.g. curl/server-to-server health checks)
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalizedOrigin = origin.trim().replace(/\/+$/, '');
      if (allowedOrigins.includes(normalizedOrigin)) {
        callback(null, true);
        return;
      }
      callback(new Error('Origin not allowed by CORS'));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
    optionsSuccessStatus: 204,
  };

  app.use(cors(corsOptions));
  app.options('*', cors(corsOptions));

  app.use(express.json({ limit: '2mb' }));

  app.get('/', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'WriterAI Studio Node.js Backend',
      health: '/api/health',
    });
  });

  app.get('/api/health', async (_req: Request, res: Response) => {
    let adkReachable = false;
    let adkConfigured = false;
    try {
      const adkRes = await fetch(`${env.ADK_SERVICE_URL.replace(/\/+$/, '')}/health`);
      if (adkRes.ok) {
        adkReachable = true;
        const body = (await adkRes.json()) as { status?: string };
        adkConfigured = body.status === 'ok';
      }
    } catch {
      adkReachable = false;
    }

    res.json({
      status: 'ok',
      node_env: env.NODE_ENV,
      supabase_configured: Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY),
      adk_service_reachable: adkReachable,
      adk_service_configured: adkConfigured,
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api', projectsRoutes);
  app.use('/api', chaptersRoutes);
  app.use('/api', workspaceRoutes);

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err.message === 'Origin not allowed by CORS') {
      res.status(403).json({ detail: 'CORS policy: Origin not allowed.' });
      return;
    }
    res.status(500).json({ detail: 'Internal server error.' });
  });

  return app;
}
