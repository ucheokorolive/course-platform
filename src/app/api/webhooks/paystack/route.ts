import { fulfillOrder } from "@/lib/billing";
import { verifyPaystackSignature } from "@/lib/payments/paystack";

/** Set this URL as the webhook in Paystack → Settings → API Keys & Webhooks. */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyPaystackSignature(raw, req.headers.get("x-paystack-signature"))) {
    return new Response("Invalid signature", { status: 401 });
  }
  const event = JSON.parse(raw);
  if (event.event === "charge.success" && event.data?.reference) {
    // fulfillOrder re-verifies with the Paystack API before granting anything.
    await fulfillOrder(event.data.reference).catch((e) => console.error("Paystack webhook", e));
  }
  return new Response("ok");
}
