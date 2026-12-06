/* eslint-disable @typescript-eslint/no-explicit-any -- untyped provider API responses */
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../env";
import type { PaymentProvider, VerifyResult } from "./types";

const BASE = "https://api.paystack.co";

async function call<T = any>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  if (!env.paystackSecret) throw new Error("PAYSTACK_SECRET_KEY is not set");
  const res = await fetch(BASE + path, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Bearer ${env.paystackSecret}`, "Content-Type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.status === false) {
    throw new Error(`Paystack ${path}: ${json.message ?? res.statusText}`);
  }
  return json;
}

function toResult(d: any): VerifyResult {
  const status = d.status === "success" ? "success" : ["failed", "abandoned", "reversed"].includes(d.status) ? "failed" : "pending";
  return {
    status,
    amount: d.amount,
    currency: d.currency,
    providerTxId: String(d.id ?? ""),
    authorization: d.authorization?.reusable ? d.authorization.authorization_code : undefined,
    cardLast4: d.authorization?.last4,
    email: d.customer?.email,
    message: d.gateway_response,
  };
}

export const paystack: PaymentProvider = {
  async initialize({ reference, amount, currency, email, callbackUrl, title }) {
    const json = await call("/transaction/initialize", {
      method: "POST",
      body: { reference, amount, currency, email, callback_url: callbackUrl, metadata: { title } },
    });
    return { checkoutUrl: json.data.authorization_url };
  },

  async verify(reference) {
    const json = await call(`/transaction/verify/${encodeURIComponent(reference)}`);
    return toResult(json.data);
  },

  async chargeSaved({ authorization, email, amount, currency, reference }) {
    try {
      const json = await call("/transaction/charge_authorization", {
        method: "POST",
        body: { authorization_code: authorization, email, amount, currency, reference },
      });
      return toResult(json.data);
    } catch (e) {
      return { status: "failed", amount, currency, message: (e as Error).message };
    }
  },

  async refund({ reference }) {
    await call("/refund", { method: "POST", body: { transaction: reference } });
  },
};

/** Paystack signs webhooks with HMAC-SHA512 of the raw body using your secret key. */
export function verifyPaystackSignature(rawBody: string, signature: string | null) {
  if (!signature || !env.paystackSecret) return false;
  const expected = Buffer.from(createHmac("sha512", env.paystackSecret).update(rawBody).digest("hex"));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
