"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fulfillOrder, startCheckout } from "@/lib/billing";
import { availableProviders } from "@/lib/payments";
import { mockPaymentsEnabled } from "@/lib/env";

export async function beginCheckout(productSlug: string, formData: FormData) {
  const user = await requireUser(`/checkout/${productSlug}`);
  const product = await db.product.findUnique({ where: { slug: productSlug } });
  if (!product || !product.active) redirect("/");

  const provider = String(formData.get("provider") ?? "");
  const coupon = String(formData.get("coupon") ?? "");
  if (!availableProviders().some((p) => p.name === provider)) {
    redirect(`/checkout/${productSlug}?error=${encodeURIComponent("Choose a payment method")}&coupon=${encodeURIComponent(coupon)}`);
  }

  let target: string;
  try {
    ({ redirectTo: target } = await startCheckout({
      userId: user.id, email: user.email, name: user.name, product, couponCode: coupon,
      provider: provider as "PAYSTACK" | "FLUTTERWAVE" | "MOCK",
    }));
  } catch (e) {
    console.error(e);
    redirect(`/checkout/${productSlug}?error=${encodeURIComponent((e as Error).message || "Couldn't start payment")}&coupon=${encodeURIComponent(coupon)}`);
  }
  redirect(target);
}

/** Dev-only: the mock checkout page records the chosen outcome on the order. */
export async function completeMockPayment(reference: string, outcome: "success" | "failed") {
  if (!mockPaymentsEnabled()) throw new Error("Mock payments are disabled");
  const user = await requireUser();
  await db.order.updateMany({
    where: { reference, userId: user.id, provider: "MOCK", status: "PENDING" },
    data: { providerTxId: outcome === "success" ? "mock_success" : "mock_failed" },
  });
  await fulfillOrder(reference);
  redirect(`/checkout/success?reference=${reference}`);
}
