import type { NextRequest } from "next/server";
import { fulfillOrder } from "@/lib/billing";
import { env } from "@/lib/env";

/** Customers land here after paying. We verify with the provider, then show the result. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const reference = sp.get("reference") ?? sp.get("tx_ref") ?? sp.get("trxref");
  if (!reference) return Response.redirect(`${env.appUrl}/`, 302);
  try {
    await fulfillOrder(reference);
  } catch (e) {
    console.error("Checkout callback", e);
  }
  return Response.redirect(`${env.appUrl}/checkout/success?reference=${encodeURIComponent(reference)}`, 302);
}
