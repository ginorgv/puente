import type { CheckoutInput, CheckoutResult, PaymentProvider, WebhookResult } from './types';

/**
 * Proveedor "manual" para la beta: crea la orden en estado PENDING y
 * un administrador la confirma desde el panel (o se acreditan monedas
 * directamente). No mueve dinero real.
 */
export class ManualProvider implements PaymentProvider {
  name = 'manual';

  async createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
    return {
      provider: this.name,
      providerRef: `manual_${input.orderId}`,
      checkoutUrl: null,
    };
  }

  async verifyWebhook(): Promise<WebhookResult | null> {
    return null;
  }
}
