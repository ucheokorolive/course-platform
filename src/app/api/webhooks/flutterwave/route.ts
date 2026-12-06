import { fulfillOrder } from "@/lib/billing";
import { verifyFlutterwaveHash } from "@/lib/payments/flutterwave";

/** Set this URL and a secret hash in Flutterwave → Settings → Webhooks. */
export async function POST(req: Request) {
  if (!verifyFlutterwaveHash(req.headers.get("verif-hash"))) {
    return new Response("Invalid signature", { status: 401 });
  }
  const event = await req.json();
  const ref = event.data?.tx_ref ?? event.txRef;
  if ((event.event === "charge.completed" || event["event.type"]) && ref) {
    // fulfillOrder re-verifies with the Flutterwave API before granting anything.
    await fulfillOrder(ref).catch((e) => console.error("Flutterwave webhook", e));
  }
  return new Response("ok");
}
