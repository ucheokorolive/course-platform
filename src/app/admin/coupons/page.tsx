import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { createCoupon, toggleCoupon } from "@/app/actions/admin";

export default async function AdminCoupons({ searchParams }: PageProps<"/admin/coupons">) {
  const sp = await searchParams;
  const [coupons, products] = await Promise.all([
    db.coupon.findMany({ orderBy: { createdAt: "desc" }, include: { products: { include: { product: { select: { name: true } } } } } }),
    db.product.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Coupons</h1>
      {sp.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{String(sp.error)}</p>}

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-100 text-left text-xs text-slate-500">
            <tr><th className="px-4 py-2">Code</th><th className="px-4 py-2">Discount</th><th className="px-4 py-2">Applies to</th><th className="px-4 py-2">Used</th><th className="px-4 py-2">Expires</th><th /></tr>
          </thead>
          <tbody>
            {coupons.map((c) => (
              <tr key={c.id} className={`border-b border-slate-50 ${c.active ? "" : "text-slate-400"}`}>
                <td className="px-4 py-2 font-mono font-medium">{c.code}</td>
                <td className="px-4 py-2">
                  {c.discountType === "PERCENT" ? `${c.value}%` : formatMoney(c.value, "NGN")}
                  <div className="text-xs text-slate-500">{c.durationCycles == null ? "every renewal" : c.durationCycles === 1 ? "first payment" : `first ${c.durationCycles} payments`}</div>
                </td>
                <td className="px-4 py-2 text-xs">{c.products.map((p) => p.product.name).join(", ") || "All products"}</td>
                <td className="px-4 py-2">{c.redemptions}{c.maxRedemptions != null && ` / ${c.maxRedemptions}`}</td>
                <td className="px-4 py-2 text-xs">{c.expiresAt?.toLocaleDateString("en-GB") ?? "Never"}</td>
                <td className="px-4 py-2 text-right">
                  <form action={toggleCoupon.bind(null, c.id)}>
                    <button className="btn-secondary btn-sm">{c.active ? "Disable" : "Enable"}</button>
                  </form>
                </td>
              </tr>
            ))}
            {coupons.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-500">No coupons yet.</td></tr>}
          </tbody>
        </table>
      </div>

      <form action={createCoupon} className="card space-y-4">
        <h2 className="font-semibold">New coupon</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div><label className="label">Code</label><input name="code" className="input uppercase" required placeholder="LAUNCH50" /></div>
          <div>
            <label className="label">Type</label>
            <select name="discountType" className="input"><option value="PERCENT">Percent off</option><option value="FIXED">Fixed amount off</option></select>
          </div>
          <div><label className="label">Value (% or amount)</label><input name="value" className="input" required inputMode="decimal" placeholder="50" /></div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div><label className="label">Max uses (optional)</label><input name="maxRedemptions" type="number" min="1" className="input" /></div>
          <div><label className="label">Expires (optional)</label><input name="expiresAt" type="date" className="input" /></div>
          <div>
            <label className="label">For subscriptions, discount applies to</label>
            <select name="durationCycles" className="input">
              <option value="1">First payment only</option>
              <option value="3">First 3 payments</option>
              <option value="6">First 6 payments</option>
              <option value="12">First 12 payments</option>
              <option value="forever">Every payment</option>
            </select>
          </div>
        </div>
        <fieldset>
          <legend className="label">Limit to products (leave empty for all)</legend>
          <div className="grid gap-1 sm:grid-cols-2">
            {products.map((p) => (
              <label key={p.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="productIds" value={p.id} /> {p.name}</label>
            ))}
          </div>
        </fieldset>
        <button className="btn-primary">Create coupon</button>
      </form>
    </div>
  );
}
