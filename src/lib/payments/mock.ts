import { db } from "../db";
import { env } from "../env";
import type { PaymentProvider } from "./types";

/**
 * Development-only provider. Checkout goes to /checkout/mock where you choose success or failure.
 * The chosen outcome is recorded on the order's providerTxId ("mock_success" / "mock_failed").
 */
export const mock: PaymentProvider = {
  async initialize({ reference }) {
    return { checkoutUrl: `${env.appUrl}/checkout/mock?reference=${encodeURIComponent(reference)}` };
  },
  async verify(reference) {
    const order = await db.order.findUnique({ where: { reference }, include: { user: true } });
    const outcome = order?.providerTxId;
    return {
      status: outcome === "mock_success" ? "success" : outcome === "mock_failed" ? "failed" : "pending",
      amount: order?.amount ?? 0,
      currency: order?.currency ?? "NGN",
      providerTxId: outcome ?? undefined,
      authorization: "mock_auth_ok",
      cardLast4: "4242",
      email: order?.user.email,
    };
  },
  async chargeSaved({ authorization, amount, currency }) {
    // Set a subscription's authorization to "mock_auth_fail" to simulate a declined renewal.
    const ok = authorization !== "mock_auth_fail";
    return { status: ok ? "success" : "failed", amount, currency, providerTxId: ok ? "mock_success" : undefined, message: ok ? undefined : "Declined (mock)" };
  },
  async refund() {},
};
