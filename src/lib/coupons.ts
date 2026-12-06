import "server-only";
import type { Coupon, Product } from "@prisma/client";
import { db } from "./db";

export function discountFor(coupon: Pick<Coupon, "discountType" | "value">, amount: number) {
  const off = coupon.discountType === "PERCENT" ? Math.round((amount * coupon.value) / 100) : coupon.value;
  return Math.min(Math.max(off, 0), amount);
}

/** Validate a coupon code for a product. Returns the coupon or a human-readable error. */
export async function findValidCoupon(
  code: string | undefined | null,
  product: Pick<Product, "id">,
): Promise<{ coupon: Coupon | null; error?: string }> {
  const normalized = code?.trim().toUpperCase();
  if (!normalized) return { coupon: null };
  const coupon = await db.coupon.findUnique({ where: { code: normalized }, include: { products: true } });
  if (!coupon || !coupon.active) return { coupon: null, error: "That coupon code isn't valid." };
  if (coupon.expiresAt && coupon.expiresAt < new Date()) return { coupon: null, error: "That coupon has expired." };
  if (coupon.maxRedemptions != null && coupon.redemptions >= coupon.maxRedemptions)
    return { coupon: null, error: "That coupon has been fully redeemed." };
  if (coupon.products.length && !coupon.products.some((p) => p.productId === product.id))
    return { coupon: null, error: "That coupon doesn't apply to this product." };
  return { coupon };
}
