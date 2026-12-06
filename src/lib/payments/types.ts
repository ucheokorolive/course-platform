export type ProviderName = "PAYSTACK" | "FLUTTERWAVE" | "MOCK";

export type VerifyResult = {
  status: "success" | "failed" | "pending";
  amount: number; // minor units
  currency: string;
  providerTxId?: string;
  authorization?: string; // reusable card token for subscriptions
  cardLast4?: string;
  email?: string;
  message?: string;
};

export interface PaymentProvider {
  /** Start a hosted checkout. Returns the URL to send the customer to. */
  initialize(input: {
    reference: string;
    amount: number;
    currency: string;
    email: string;
    name: string;
    title: string;
    callbackUrl: string;
  }): Promise<{ checkoutUrl: string }>;
  /** Ask the provider for the final state of a transaction. Never trust redirects or webhooks alone. */
  verify(reference: string): Promise<VerifyResult>;
  /** Charge a saved card (subscription renewals). */
  chargeSaved(input: {
    authorization: string;
    email: string;
    amount: number;
    currency: string;
    reference: string;
  }): Promise<VerifyResult>;
  refund(input: { reference: string; providerTxId?: string | null }): Promise<void>;
}
