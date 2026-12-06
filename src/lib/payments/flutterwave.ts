/* eslint-disable @typescript-eslint/no-explicit-any -- untyped provider API responses */
import { timingSafeEqual } from "node:crypto";
import { env } from "../env";
import type { PaymentProvider, VerifyResult } from "./types";

const BASE = "https://api.flutterwave.com/v3";

async function call<T = any>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  if (!env.flutterwaveSecret) throw new Error("FLUTTERWAVE_SECRET_KEY is not set");
  const res = await fetch(BASE + path, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Bearer ${env.flutterwaveSecret}`, "Content-Type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.status === "error") {
    throw new Error(`Flutterwave ${path}: ${json.message ?? res.statusText}`);
  }
  return json;
}

// Flutterwave amounts are in major units (naira); we store minor units (kobo).
const toMajor = (minor: number) => minor / 100;
const toMinor = (major: number) => Math.round(Number(major) * 100);

function toResult(d: any): VerifyResult {
  const status = d.status === "successful" ? "success" : d.status === "failed" ? "failed" : "pending";
  return {
    status,
    amount: toMinor(d.amount),
    currency: d.currency,
    providerTxId: String(d.id ?? ""),
    authorization: d.card?.token,
    cardLast4: d.card?.last_4digits,
    email: d.customer?.email,
    message: d.processor_response,
  };
}

export const flutterwave: PaymentProvider = {
  async initialize({ reference, amount, currency, email, name, callbackUrl, title }) {
    const json = await call("/payments", {
      method: "POST",
      body: {
        tx_ref: reference,
        amount: toMajor(amount),
        currency,
        redirect_url: callbackUrl,
        customer: { email, name },
        customizations: { title },
      },
    });
    return { checkoutUrl: json.data.link };
  },

  async verify(reference) {
    const json = await call(`/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`);
    return toResult(json.data);
  },

  async chargeSaved({ authorization, email, amount, currency, reference }) {
    try {
      const json = await call("/tokenized-charges", {
        method: "POST",
        body: { token: authorization, email, currency, amount: toMajor(amount), tx_ref: reference },
      });
      return toResult(json.data);
    } catch (e) {
      return { status: "failed", amount, currency, message: (e as Error).message };
    }
  },

  async refund({ providerTxId }) {
    if (!providerTxId) throw new Error("Missing Flutterwave transaction id");
    await call(`/transactions/${providerTxId}/refund`, { method: "POST", body: {} });
  },
};

/** Flutterwave sends the "secret hash" you set in the dashboard in the verif-hash header. */
export function verifyFlutterwaveHash(header: string | null) {
  if (!header || !env.flutterwaveWebhookHash) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(env.flutterwaveWebhookHash);
  return a.length === b.length && timingSafeEqual(a, b);
}
