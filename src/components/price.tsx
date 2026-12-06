import type { Product } from "@prisma/client";
import { formatMoney, INTERVAL_LABEL } from "@/lib/money";

export function priceLabel(p: Pick<Product, "amount" | "currency" | "priceType" | "interval">) {
  const base = formatMoney(p.amount, p.currency);
  return p.priceType === "SUBSCRIPTION" && p.interval ? `${base} / ${INTERVAL_LABEL[p.interval]}` : base;
}

export function ProductCard({ product, courseCount }: { product: Product; courseCount: number }) {
  return (
    <div className="card flex flex-col gap-3">
      <div>
        <div className="font-semibold">{product.name}</div>
        {product.description && <p className="mt-1 text-sm text-slate-600">{product.description}</p>}
      </div>
      <div className="text-2xl font-bold">{priceLabel(product)}</div>
      <ul className="space-y-1 text-sm text-slate-600">
        {product.priceType === "ONE_TIME" ? <li>✓ One-time payment, lifetime access</li> : <li>✓ Cancel any time</li>}
        {product.trialDays > 0 && <li>✓ {product.trialDays}-day free trial</li>}
        {courseCount > 1 && <li>✓ Includes {courseCount} courses</li>}
      </ul>
      <a href={`/checkout/${product.slug}`} className="btn-primary mt-auto">
        {product.trialDays > 0 ? "Start free trial" : product.priceType === "SUBSCRIPTION" ? "Subscribe" : "Buy now"}
      </a>
    </div>
  );
}
