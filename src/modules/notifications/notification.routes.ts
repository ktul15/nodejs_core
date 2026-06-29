import { Router } from 'express';
import { notificationController } from './notification.controller';
import { authenticate } from '../../shared/middleware/authenticate';

const router = Router();

router.use(authenticate);

router.get('/', notificationController.getMyNotifications);
router.patch('/:id/read', notificationController.markAsRead);

export default router;
