import Stripe from 'stripe';
import { env } from '../../config/env';
import { paymentRepository } from './payment.repository.provider';
import { AppError } from '../../shared/errors/AppError';
import { CreatePaymentIntentResult } from './payment.types';

type StripeClient = InstanceType<typeof Stripe>;

let stripeClient: StripeClient | null = null;

const getStripe = (): StripeClient => {
  if (!stripeClient) {
    if (!env.STRIPE_SECRET_KEY) {
      throw new AppError('Payment service not configured', 500, 'SERVICE_UNAVAILABLE');
    }
    stripeClient = new Stripe(env.STRIPE_SECRET_KEY, { apiVersion: '2026-05-27.dahlia' });
  }
  return stripeClient;
};

export const paymentService = {
  async createPaymentIntent(
    userId: string,
    amount: number,
    currency = 'usd',
    metadata: Record<string, string> = {}
  ): Promise<CreatePaymentIntentResult> {
    const stripe = getStripe();
    const intent = await stripe.paymentIntents.create({
      amount: Math.round(amount * 100),
      currency,
      metadata: { userId, ...metadata },
    });

    await paymentRepository.create({
      userId,
      stripePaymentIntentId: intent.id,
      amount,
      currency,
      status: 'pending',
    });

    return { clientSecret: intent.client_secret, paymentIntentId: intent.id };
  },

  async handleWebhook(rawBody: Buffer, signature: string): Promise<{ received: boolean }> {
    const stripe = getStripe();

    let event: ReturnType<typeof stripe.webhooks.constructEvent>;
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET!);
    } catch {
      throw new AppError('Invalid webhook signature', 400, 'INVALID_SIGNATURE');
    }

    const obj = event.data.object as { id: string };

    switch (event.type) {
      case 'payment_intent.succeeded':
        await paymentRepository.updateStatusByStripeId(obj.id, 'succeeded');
        break;
      case 'payment_intent.payment_failed':
        await paymentRepository.updateStatusByStripeId(obj.id, 'failed');
        break;
    }

    return { received: true };
  },

  async getUserPayments(userId: string, page = 1, limit = 20) {
    return paymentRepository.findManyByUser(userId, page, limit);
  },
};
