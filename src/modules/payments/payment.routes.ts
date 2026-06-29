import { Router } from 'express';
import { paymentController } from './payment.controller';
import { authenticate } from '../../shared/middleware/authenticate';
import { validate } from '../../shared/middleware/validate';
import { createPaymentIntentSchema } from './payment.schema';

const router = Router();

// No auth — Stripe webhook validates via signature
router.post('/webhook', paymentController.webhook);

router.use(authenticate);
router.post('/create-intent', validate(createPaymentIntentSchema), paymentController.createPaymentIntent);
router.get('/history', paymentController.getHistory);

export default router;
