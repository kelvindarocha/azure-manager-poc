import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  getDashboardStats,
  listVMs,
  getVM,
  createVM,
  deleteVM,
  startVM,
  stopVM,
  restartVM,
  syncVMs,
  getVMLogs,
  getVMMetrics,
  debugVMMetrics,
  installAMA,
  fixDCR,
  getVMPricing,
  initializeInfrastructure,
} from '../controllers/vmController';

const router = Router();

const vmCreateLimiter = rateLimit({
  windowMs: 60_000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Limite de criação de VMs atingido. Tente em 1 minuto.' },
});

router.get('/stats',       getDashboardStats);
router.get('/sync',        syncVMs);
router.get('/pricing',     getVMPricing);
router.post('/initialize', initializeInfrastructure);
router.get('/',      listVMs);
router.get('/:id',   getVM);
router.post('/',     vmCreateLimiter, createVM);
router.delete('/:id', deleteVM);
router.post('/:id/start',   startVM);
router.post('/:id/stop',    stopVM);
router.post('/:id/restart', restartVM);
router.get('/:id/logs',     getVMLogs);
router.get('/:id/metrics',  getVMMetrics);
router.post('/:id/install-ama', installAMA);
router.post('/:id/fix-dcr',     fixDCR);

// Debug endpoint: only available outside production
if (process.env.NODE_ENV !== 'production') {
  router.get('/:id/metrics/debug', debugVMMetrics);
}

export default router;
