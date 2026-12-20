export type CheckoutInput = {
  orderId: string;
  product: { code: string; name: string; coins: number; priceCents: number; currency: string };
  userEmail: string;
  successUrl: string;
  cancelUrl: string;
};

export type CheckoutResult = {
  provider: string;
  providerRef: string;
  checkoutUrl: string | null;
};

export type WebhookResult = {
  eventId: string;
  type: string;
  orderId: string | null;
  providerRef: string | null;
};

/**
 * Adaptador de pagos. Cambiar de proveedor (manual -> Stripe -> Paddle)
 * no debe tocar el resto de la app: solo se implementa esta interfaz.
 */
export interface PaymentProvider {
  name: string;
  createCheckout(input: CheckoutInput): Promise<CheckoutResult>;
  verifyWebhook(
    rawBody: string,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<WebhookResult | null>;
}
