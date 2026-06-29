import { Router } from 'express';
import multer from 'multer';
import { storageController } from './storage.controller';
import { authenticate } from '../../shared/middleware/authenticate';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

router.use(authenticate);

router.post('/upload', upload.single('file'), storageController.upload);
router.get('/presign', storageController.getPresignedUrl);
router.post('/presign-upload', storageController.getPresignedUploadUrl);
router.delete('/:key', storageController.deleteFile);

export default router;
