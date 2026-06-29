import { Router } from 'express';
import { adminController } from './admin.controller';
import { authenticate } from '../../shared/middleware/authenticate';
import { requireRole } from '../rbac/rbac.middleware';
import { ROLES } from '../rbac/roles.config';

const router = Router();

router.use(authenticate, requireRole(ROLES.ADMIN, ROLES.SUPER_ADMIN));

router.get('/dashboard', adminController.getDashboard);
router.get('/users', adminController.getUsers);
router.patch('/users/:id/role', adminController.updateUserRole);
router.patch('/users/:id/toggle-active', adminController.toggleUserActive);

export default router;
