import { Router } from 'express';
import multer from 'multer';
import { userController } from './user.controller';
import { authenticate } from '../../shared/middleware/authenticate';
import { validate } from '../../shared/middleware/validate';
import { updateProfileSchema, registerFcmTokenSchema } from './user.schema';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.use(authenticate);

router.get('/me', userController.getMe);
router.patch('/me', validate(updateProfileSchema), userController.updateMe);
router.post('/me/avatar', upload.single('avatar'), userController.updateAvatar);
router.post('/me/fcm-token', validate(registerFcmTokenSchema), userController.registerFcmToken);

export default router;
