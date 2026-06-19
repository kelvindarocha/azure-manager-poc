import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { login } from '../controllers/authController';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas tentativas. Tente novamente em 15 minutos.' },
});

router.post('/login', loginLimiter, login);

export default router;
