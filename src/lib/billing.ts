import "server-only";
import { randomBytes } from "node:crypto";
import type { Order, Product, Subscription } from "@prisma/client";
import { db } from "./db";
import { env } from "./env";
import { addInterval } from "./money";
import { discountFor, findValidCoupon } from "./coupons";
import { getProvider } from "./payments";
import type { VerifyResult } from "./payments/types";

export const newReference = (prefix = "ord") => `${prefix}_${randomBytes(10).toString("hex")}`;

// ─── Checkout ───────────────────────────────────────────────────────────────

export type CheckoutQuote = {
  product: Product;
  basePrice: number;
  discount: number;
  dueNow: number; // what the customer pays today
  kind: "PURCHASE" | "SUBSCRIPTION_START" | "TRIAL_VERIFICATION";
  couponError?: string;
  couponId?: string;
  /** Subscriptions: what renewals will cost (after any recurring coupon). */
  recurring?: number;
};

export async function quote(product: Product, couponCode?: string | null): Promise<CheckoutQuote> {
  const { coupon, error } = await findValidCoupon(couponCode, product);
  const discount = coupon ? discountFor(coupon, product.amount) : 0;
  const base = { product, basePrice: product.amount, discount, couponError: error, couponId: coupon?.id };

  if (product.priceType === "ONE_TIME") {
    return { ...base, dueNow: product.amount - discount, kind: "PURCHASE" };
  }
  const recurringDiscounted = coupon && coupon.durationCycles == null ? product.amount - discount : product.amount;
  const firstCycle = product.amount - discount;
  if (product.trialDays > 0 || firstCycle === 0) {
    // Card is saved with a small verification charge that is refunded straight away.
    return { ...base, dueNow: env.trialVerificationAmount, kind: "TRIAL_VERIFICATION", recurring: recurringDiscounted };
  }
  return { ...base, dueNow: firstCycle, kind: "SUBSCRIPTION_START", recurring: recurringDiscounted };
}

/** Create a pending order and return where to send the customer. */
export async function startCheckout(opts: {
  userId: string;
  email: string;
  name: string;
  product: Product;
  couponCode?: string | null;
  provider: "PAYSTACK" | "FLUTTERWAVE" | "MOCK";
}): Promise<{ redirectTo: string }> {
  const q = await quote(opts.product, opts.couponCode);
  if (q.couponError) throw new Error(q.couponError);

  const order = await db.order.create({
    data: {
      reference: newReference(),
      userId: opts.userId,
      productId: opts.product.id,
      kind: q.kind,
      provider: opts.provider,
      amount: q.dueNow,
      currency: opts.product.currency,
      couponId: q.couponId,
      discountAmount: q.discount,
    },
  });

  // 100% off a one-time product: nothing to charge.
  if (q.dueNow === 0) {
    await applyPaidOrder(order, { status: "success", amount: 0, currency: order.currency });
    return { redirectTo: `/checkout/success?reference=${order.reference}` };
  }

  const { checkoutUrl } = await getProvider(opts.provider).initialize({
    reference: order.reference,
    amount: order.amount,
    currency: order.currency,
    email: opts.email,
    name: opts.name,
    title: opts.product.name,
    callbackUrl: `${env.appUrl}/checkout/callback?reference=${order.reference}`,
  });
  return { redirectTo: checkoutUrl };
}

// ─── Fulfilment ─────────────────────────────────────────────────────────────

/**
 * Verify an order with its provider and grant access if paid. Safe to call many times and
 * concurrently (redirect callback + webhook): only the first caller applies the order.
 */
export async function fulfillOrder(reference: string): Promise<Order | null> {
  const order = await db.order.findUnique({ where: { reference } });
  if (!order || order.status !== "PENDING") return order;
  if (order.provider === "MANUAL") return order;

  const result = await getProvider(order.provider).verify(reference);
  if (result.status === "pending") return order;
  if (result.status === "failed") {
    await db.order.updateMany({
      where: { id: order.id, status: "PENDING" },
      data: { status: "FAILED", failureReason: result.message ?? "Payment failed" },
    });
    await onRenewalFailed(order, result.message);
    return db.order.findUnique({ where: { id: order.id } });
  }
  if (result.amount < order.amount || result.currency !== order.currency) {
    await db.order.update({
      where: { id: order.id },
      data: { status: "FAILED", failureReason: `Amount mismatch: got ${result.amount} ${result.currency}` },
    });
    return db.order.findUnique({ where: { id: order.id } });
  }
  await applyPaidOrder(order, result);
  return db.order.findUnique({ where: { id: order.id } });
}

async function applyPaidOrder(order: Order, result: VerifyResult) {
  // Atomic PENDING → PAID transition guards against double fulfilment.
  const claimed = await db.order.updateMany({
    where: { id: order.id, status: "PENDING" },
    data: { status: "PAID", paidAt: new Date(), providerTxId: result.providerTxId ?? order.providerTxId },
  });
  if (claimed.count === 0) return;

  const product = await db.product.findUniqueOrThrow({
    where: { id: order.productId },
    include: { courses: true },
  });
  const coupon = order.couponId ? await db.coupon.findUnique({ where: { id: order.couponId } }) : null;
  if (coupon && order.kind !== "RENEWAL") {
    await db.coupon.update({ where: { id: coupon.id }, data: { redemptions: { increment: 1 } } });
  }
  const now = new Date();

  if (order.kind === "PURCHASE") {
    for (const { courseId } of product.courses) {
      const existing = await db.enrollment.findFirst({
        where: { userId: order.userId, courseId, source: "PURCHASE", revokedAt: null },
      });
      if (!existing) await db.enrollment.create({ data: { userId: order.userId, courseId, source: "PURCHASE" } });
    }
    return;
  }

  if (order.kind === "SUBSCRIPTION_START" || order.kind === "TRIAL_VERIFICATION") {
    const interval = product.interval ?? "MONTHLY";
    const isTrial = order.kind === "TRIAL_VERIFICATION" && product.trialDays > 0;
    // A verification charge without a trial means the first cycle was free via a coupon.
    const couponUsedNow = !isTrial;
    const sub = await db.subscription.create({
      data: {
        userId: order.userId,
        productId: product.id,
        provider: order.provider,
        status: isTrial ? "TRIALING" : "ACTIVE",
        authorization: result.authorization,
        authEmail: result.email,
        cardLast4: result.cardLast4,
        currentPeriodEnd: isTrial ? new Date(now.getTime() + product.trialDays * 86400_000) : addInterval(now, interval),
        couponId: coupon?.id,
        couponCyclesLeft:
          coupon && coupon.durationCycles != null ? Math.max(coupon.durationCycles - (couponUsedNow ? 1 : 0), 0) : null,
      },
    });
    await db.order.update({ where: { id: order.id }, data: { subscriptionId: sub.id } });
    await db.enrollment.createMany({
      data: product.courses.map(({ courseId }) => ({
        userId: order.userId, courseId, source: "SUBSCRIPTION" as const, subscriptionId: sub.id,
      })),
    });

    if (order.kind === "TRIAL_VERIFICATION" && order.amount > 0) {
      try {
        await getProvider(order.provider).refund({ reference: order.reference, providerTxId: result.providerTxId });
        await db.order.update({ where: { id: order.id }, data: { status: "REFUNDED" } });
      } catch (e) {
        console.error(`Refund of verification charge ${order.reference} failed:`, e);
      }
    }
    return;
  }

  if (order.kind === "RENEWAL" && order.subscriptionId) {
    const sub = await db.subscription.findUniqueOrThrow({ where: { id: order.subscriptionId } });
    const base = sub.currentPeriodEnd > now ? sub.currentPeriodEnd : now;
    await db.subscription.update({
      where: { id: sub.id },
      data: {
        status: "ACTIVE",
        currentPeriodEnd: addInterval(base, product.interval ?? "MONTHLY"),
        failedAttempts: 0,
        nextRetryAt: null,
        couponCyclesLeft:
          sub.couponId && sub.couponCyclesLeft != null ? Math.max(sub.couponCyclesLeft - 1, 0) : sub.couponCyclesLeft,
        // Some providers return a fresh token on each charge.
        authorization: result.authorization ?? sub.authorization,
      },
    });
  }
}

// ─── Renewals ───────────────────────────────────────────────────────────────

const RETRY_DAYS = [1, 3, 5]; // after the 1st, 2nd, 3rd failure; the 4th failure ends the subscription

async function onRenewalFailed(order: Order, reason?: string) {
  if (order.kind !== "RENEWAL" || !order.subscriptionId) return;
  const sub = await db.subscription.findUnique({ where: { id: order.subscriptionId } });
  if (!sub) return;
  const attempts = sub.failedAttempts + 1;
  const retryIn = RETRY_DAYS[attempts - 1];
  await db.subscription.update({
    where: { id: sub.id },
    data: retryIn
      ? { status: "PAST_DUE", failedAttempts: attempts, nextRetryAt: new Date(Date.now() + retryIn * 86400_000) }
      : { status: "EXPIRED", failedAttempts: attempts, nextRetryAt: null },
  });
  console.warn(`Renewal failed for subscription ${sub.id} (attempt ${attempts}): ${reason ?? "unknown"}`);
}

export async function renewSubscription(sub: Subscription & { product: Product }) {
  // Don't double-charge while an earlier renewal is still pending at the provider.
  const pending = await db.order.findFirst({
    where: { subscriptionId: sub.id, kind: "RENEWAL", status: "PENDING", createdAt: { gt: new Date(Date.now() - 86400_000) } },
  });
  if (pending) return { skipped: true };

  let amount = sub.product.amount;
  let discount = 0;
  if (sub.couponId && (sub.couponCyclesLeft == null || sub.couponCyclesLeft > 0)) {
    const coupon = await db.coupon.findUnique({ where: { id: sub.couponId } });
    if (coupon) discount = discountFor(coupon, amount);
  }
  amount -= discount;

  const order = await db.order.create({
    data: {
      reference: newReference("ren"),
      userId: sub.userId,
      productId: sub.productId,
      kind: "RENEWAL",
      provider: sub.provider,
      amount,
      currency: sub.product.currency,
      couponId: discount ? sub.couponId : null,
      discountAmount: discount,
      subscriptionId: sub.id,
    },
  });

  if (amount === 0) {
    await applyPaidOrder(order, { status: "success", amount: 0, currency: order.currency });
    return { ok: true };
  }
  if (!sub.authorization || !sub.authEmail) {
    await db.order.update({ where: { id: order.id }, data: { status: "FAILED", failureReason: "No saved card" } });
    await onRenewalFailed(order, "No saved card");
    return { ok: false };
  }

  const result = await getProvider(sub.provider).chargeSaved({
    authorization: sub.authorization,
    email: sub.authEmail,
    amount,
    currency: order.currency,
    reference: order.reference,
  });
  if (result.status === "success") {
    await applyPaidOrder(order, result);
    return { ok: true };
  }
  if (result.status === "failed") {
    await db.order.update({ where: { id: order.id }, data: { status: "FAILED", failureReason: result.message ?? "Declined" } });
    await onRenewalFailed(order, result.message);
    return { ok: false };
  }
  return { pending: true }; // the webhook will settle it
}

/** Run by the cron endpoint. Charges due subscriptions and expires ended ones. */
export async function runBilling(now = new Date()) {
  const expired = await db.subscription.updateMany({
    where: { status: "CANCELED", currentPeriodEnd: { lte: now } },
    data: { status: "EXPIRED" },
  });

  const due = await db.subscription.findMany({
    where: {
      OR: [
        { status: { in: ["TRIALING", "ACTIVE"] }, cancelAtPeriodEnd: false, currentPeriodEnd: { lte: now } },
        { status: "PAST_DUE", nextRetryAt: { lte: now } },
      ],
    },
    include: { product: true },
    take: 200,
  });

  const results = [];
  for (const sub of due) {
    try {
      results.push({ id: sub.id, ...(await renewSubscription(sub)) });
    } catch (e) {
      console.error(`Renewal error for ${sub.id}`, e);
      results.push({ id: sub.id, error: (e as Error).message });
    }
  }
  return { expired: expired.count, processed: results };
}

// ─── Customer actions ───────────────────────────────────────────────────────

export async function cancelSubscription(userId: string, subscriptionId: string) {
  const sub = await db.subscription.findFirst({ where: { id: subscriptionId, userId } });
  if (!sub) throw new Error("Subscription not found");
  if (sub.status === "PAST_DUE") {
    await db.subscription.update({ where: { id: sub.id }, data: { status: "EXPIRED", nextRetryAt: null } });
  } else if (sub.status === "ACTIVE" || sub.status === "TRIALING") {
    await db.subscription.update({ where: { id: sub.id }, data: { status: "CANCELED", cancelAtPeriodEnd: true } });
  }
}

export async function resumeSubscription(userId: string, subscriptionId: string) {
  const sub = await db.subscription.findFirst({ where: { id: subscriptionId, userId } });
  if (!sub || sub.status !== "CANCELED" || sub.currentPeriodEnd <= new Date()) throw new Error("Can't resume this subscription");
  const everPaid = await db.order.count({
    where: { subscriptionId: sub.id, status: "PAID", kind: { in: ["SUBSCRIPTION_START", "RENEWAL"] } },
  });
  const wasFreeCycle = await db.order.count({ where: { subscriptionId: sub.id, kind: "TRIAL_VERIFICATION" } });
  const product = await db.product.findUnique({ where: { id: sub.productId } });
  const trialing = !everPaid && wasFreeCycle > 0 && (product?.trialDays ?? 0) > 0;
  await db.subscription.update({
    where: { id: sub.id },
    data: { status: trialing ? "TRIALING" : "ACTIVE", cancelAtPeriodEnd: false },
  });
}
