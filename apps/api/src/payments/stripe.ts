import crypto from 'node:crypto';
import { env } from '../env';
import type { CheckoutInput, CheckoutResult, PaymentProvider, WebhookResult } from './types';

/**
 * Stripe Checkout por REST (sin SDK) + verificación de firma de webhook.
 * Se activa con PAYMENT_PROVIDER=stripe y STRIPE_SECRET_KEY.
 *
 * IMPORTANTE: antes de activarlo en producción hay que resolver la
 * estructura legal (entidad fuera de Cuba, KYC de Stripe y cumplimiento
 * OFAC). Ver README.
 */
export class StripeProvider implements PaymentProvider {
  name = 'stripe';

  async createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
    const params = new URLSearchParams();
    params.set('mode', 'payment');
    params.set('success_url', input.successUrl);
    params.set('cancel_url', input.cancelUrl);
    params.set('client_reference_id', input.orderId);
    params.set('customer_email', input.userEmail);
    params.set('line_items[0][quantity]', '1');
    params.set('line_items[0][price_data][currency]', input.product.currency.toLowerCase());
    params.set('line_items[0][price_data][unit_amount]', String(input.product.priceCents));
    params.set('line_items[0][price_data][product_data][name]', `${input.product.name} — Puente`);
    params.set('metadata[orderId]', input.orderId);

    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.stripeSecretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params,
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Stripe respondió ${res.status}: ${text.slice(0, 200)}`);
    }

    const session = (await res.json()) as { id: string; url: string | null };
    return { provider: this.name, providerRef: session.id, checkoutUrl: session.url };
  }

  async verifyWebhook(
    rawBody: string,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<WebhookResult | null> {
    if (!env.stripeWebhookSecret) return null;

    const rawHeader = headers['stripe-signature'];
    const sigHeader = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    if (!sigHeader) return null;

    const parts: Record<string, string> = {};
    for (const piece of sigHeader.split(',')) {
      const idx = piece.indexOf('=');
      if (idx > 0) parts[piece.slice(0, idx)] = piece.slice(idx + 1);
    }

    const timestamp = parts.t;
    const signature = parts.v1;
    if (!timestamp || !signature) return null;

    const expected = crypto
      .createHmac('sha256', env.stripeWebhookSecret)
      .update(`${timestamp}.${rawBody}`)
      .digest('hex');

    const a = Buffer.from(expected);
    const b = Buffer.from(signature);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    // Tolerancia de 5 minutos contra replay
    if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return null;

    const event = JSON.parse(rawBody) as {
      id: string;
      type: string;
      data: { object: { id?: string; client_reference_id?: string | null; metadata?: { orderId?: string } } };
    };
    const obj = event.data?.object ?? {};
    const orderId = obj.metadata?.orderId ?? obj.client_reference_id ?? null;

    return { eventId: event.id, type: event.type, orderId, providerRef: obj.id ?? null };
  }
}
