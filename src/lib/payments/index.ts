import { env, mockPaymentsEnabled } from "../env";
import { flutterwave } from "./flutterwave";
import { mock } from "./mock";
import { paystack } from "./paystack";
import type { PaymentProvider, ProviderName } from "./types";

export function getProvider(name: string): PaymentProvider {
  if (name === "PAYSTACK") return paystack;
  if (name === "FLUTTERWAVE") return flutterwave;
  if (name === "MOCK" && mockPaymentsEnabled()) return mock;
  throw new Error(`Payment provider ${name} is not available`);
}

/** Providers shown at checkout: those with keys configured, plus Mock in development. */
export function availableProviders(): { name: ProviderName; label: string }[] {
  const list: { name: ProviderName; label: string }[] = [];
  if (env.paystackSecret) list.push({ name: "PAYSTACK", label: "Paystack" });
  if (env.flutterwaveSecret) list.push({ name: "FLUTTERWAVE", label: "Flutterwave" });
  if (mockPaymentsEnabled()) list.push({ name: "MOCK", label: "Test payment (dev only)" });
  return list;
}

export type { ProviderName };
