import { Request, Response } from 'express';
import { paymentService } from './payment.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { sendSuccess, sendCreated } from '../../shared/utils/response';

export const paymentController = {
  createPaymentIntent: asyncHandler(async (req: Request, res: Response) => {
    const { amount, currency, metadata } = req.body;
    const result = await paymentService.createPaymentIntent(
      req.user!.id,
      amount,
      currency,
      metadata
    );
    sendCreated(res, result, 'Payment intent created');
  }),

  webhook: asyncHandler(async (req: Request, res: Response) => {
    const signature = req.headers['stripe-signature'] as string;
    const result = await paymentService.handleWebhook(req.body as Buffer, signature);
    sendSuccess(res, result);
  }),

  getHistory: asyncHandler(async (req: Request, res: Response) => {
    const result = await paymentService.getUserPayments(
      req.user!.id,
      Number(req.query.page) || 1,
      Number(req.query.limit) || 20
    );
    sendSuccess(res, result);
  }),
};
