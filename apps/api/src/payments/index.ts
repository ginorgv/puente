import { env } from '../env';
import { ManualProvider } from './manual';
import { StripeProvider } from './stripe';
import type { PaymentProvider } from './types';

export const payments: PaymentProvider =
  env.paymentProvider === 'stripe' && env.stripeSecretKey ? new StripeProvider() : new ManualProvider();

export type { CheckoutInput, CheckoutResult, PaymentProvider, WebhookResult } from './types';
