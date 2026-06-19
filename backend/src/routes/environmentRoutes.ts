import { Router } from 'express';
import {
  listEnvironments,
  getEnvironment,
  createEnvironment,
  updateEnvironment,
  deleteEnvironment,
} from '../controllers/environmentController';

const router = Router();

router.get('/',       listEnvironments);
router.get('/:id',    getEnvironment);
router.post('/',      createEnvironment);
router.patch('/:id',  updateEnvironment);
router.delete('/:id', deleteEnvironment);

export default router;
