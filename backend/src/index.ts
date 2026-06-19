import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import { initDB } from './db';
import vmRoutes from './routes/vmRoutes';
import environmentRoutes from './routes/environmentRoutes';
import authRoutes from './routes/authRoutes';
import { requireAuth } from './middleware/auth';

dotenv.config();

// Fail fast on missing required env vars
const REQUIRED_ENV = ['DATABASE_URL', 'JWT_SECRET', 'ADMIN_EMAIL', 'ADMIN_PASSWORD', 'ENCRYPTION_KEY'];
for (const key of REQUIRED_ENV) {
  if (!process.env[key]) {
    console.error(`[server] Required env var "${key}" is not set`);
    process.exit(1);
  }
}

if (!process.env.CORS_ORIGIN) {
  console.warn('[security] CORS_ORIGIN not set — defaulting to * (insecure)');
}

const app = express();
const PORT = parseInt(process.env.PORT || '3001', 10);

app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json());

// Global rate limiter
app.use('/api/', rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Limite de requisições atingido. Tente em 1 minuto.' },
}));

app.use('/api/auth',         authRoutes);
app.use('/api/vms',          requireAuth, vmRoutes);
app.use('/api/environments', requireAuth, environmentRoutes);
app.get('/api/health', (_, res) => res.json({ ok: true }));

initDB()
  .then(() => {
    app.listen(PORT, () => console.log(`[server] http://localhost:${PORT}`));
  })
  .catch(err => {
    console.error('[server] Startup failed:', err);
    process.exit(1);
  });
