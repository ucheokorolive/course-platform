import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getAccessStart } from "@/lib/access";
import { quote } from "@/lib/billing";
import { availableProviders } from "@/lib/payments";
import { formatMoney, INTERVAL_LABEL } from "@/lib/money";
import { priceLabel } from "@/components/price";
import { beginCheckout } from "@/app/actions/checkout";

export const metadata = { title: "Checkout" };

export default async function CheckoutPage({ params, searchParams }: PageProps<"/checkout/[slug]">) {
  const { slug } = await params;
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect(`/signup?next=/checkout/${slug}`);

  const product = await db.product.findUnique({
    where: { slug },
    include: { courses: { include: { course: { select: { id: true, title: true, slug: true } } } } },
  });
  if (!product || !product.active) notFound();

  // Already own everything in this product?
  const owned = await Promise.all(product.courses.map((c) => getAccessStart(user, c.courseId)));
  if (product.courses.length && owned.every(Boolean)) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="text-xl font-semibold">You already have access</h1>
        <Link href="/dashboard" className="btn-primary mt-6">Go to my learning</Link>
      </main>
    );
  }

  const coupon = typeof sp.coupon === "string" ? sp.coupon : "";
  const q = await quote(product, coupon);
  const providers = availableProviders();
  const interval = product.interval ? INTERVAL_LABEL[product.interval] : "";
  const fmt = (n: number) => formatMoney(n, product.currency);

  return (
    <main className="mx-auto max-w-lg px-4 py-12">
      <h1 className="mb-6 text-2xl font-semibold">Checkout</h1>
      {sp.error && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{String(sp.error)}</p>}

      <div className="card space-y-4">
        <div>
          <div className="font-semibold">{product.name}</div>
          <div className="text-sm text-slate-600">{priceLabel(product)}</div>
          <ul className="mt-2 text-sm text-slate-600">
            {product.courses.map((c) => <li key={c.courseId}>• {c.course.title}</li>)}
          </ul>
        </div>

        {/* Coupon: a plain GET form so the quote recalculates server-side */}
        <form className="flex gap-2">
          <input name="coupon" defaultValue={coupon} placeholder="Coupon code" className="input uppercase" />
          <button className="btn-secondary">Apply</button>
        </form>
        {q.couponError && <p className="text-sm text-red-600">{q.couponError}</p>}
        {q.couponId && <p className="text-sm text-green-700">Coupon applied: −{fmt(q.discount)}</p>}

        <dl className="space-y-1 border-t border-slate-100 pt-4 text-sm">
          {q.kind === "PURCHASE" && (
            <>
              <Row k="Price" v={fmt(q.basePrice)} />
              {q.discount > 0 && <Row k="Discount" v={`−${fmt(q.discount)}`} />}
              <Row k="Total due today" v={fmt(q.dueNow)} bold />
            </>
          )}
          {q.kind === "SUBSCRIPTION_START" && (
            <>
              <Row k="First payment" v={fmt(q.dueNow)} bold />
              <Row k="Then" v={`${fmt(q.recurring!)} / ${interval}`} />
            </>
          )}
          {q.kind === "TRIAL_VERIFICATION" && (
            <>
              {product.trialDays > 0 ? (
                <Row k={`${product.trialDays}-day free trial`} v={fmt(0)} bold />
              ) : (
                <Row k={`First ${interval}`} v="Free" bold />
              )}
              <Row k="Then" v={`${fmt(q.recurring!)} / ${interval}`} />
              <p className="pt-2 text-xs text-slate-500">
                To save your card we make a {fmt(q.dueNow)} verification charge and refund it immediately.
                Cancel any time before the trial ends and you won&apos;t be charged.
              </p>
            </>
          )}
        </dl>

        <form action={beginCheckout.bind(null, product.slug)} className="space-y-3 border-t border-slate-100 pt-4">
          <input type="hidden" name="coupon" value={coupon} />
          <div className="text-sm font-medium">Pay with</div>
          {providers.length === 0 && <p className="text-sm text-red-600">No payment provider is configured.</p>}
          {providers.map((p, i) => (
            <label key={p.name} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50">
              <input type="radio" name="provider" value={p.name} defaultChecked={i === 0} required />
              {p.label}
            </label>
          ))}
          <button className="btn-primary w-full" disabled={!providers.length}>
            {q.kind === "TRIAL_VERIFICATION" ? "Start free trial" : `Pay ${fmt(q.dueNow)}`}
          </button>
        </form>
      </div>
    </main>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? "font-semibold" : "text-slate-600"}`}>
      <dt>{k}</dt><dd>{v}</dd>
    </div>
  );
}
