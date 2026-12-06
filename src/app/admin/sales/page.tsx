import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";

const KIND: Record<string, string> = {
  PURCHASE: "Purchase", SUBSCRIPTION_START: "New subscription", TRIAL_VERIFICATION: "Trial card check", RENEWAL: "Renewal",
};

export default async function AdminSales() {
  const [orders, subs] = await Promise.all([
    db.order.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { user: true, product: true, coupon: true } }),
    db.subscription.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { user: true, product: true } }),
  ]);
  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">Sales</h1>
      <section>
        <h2 className="mb-3 font-semibold">Orders</h2>
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-100 text-left text-xs text-slate-500">
              <tr><th className="px-4 py-2">Date</th><th className="px-4 py-2">Student</th><th className="px-4 py-2">Product</th><th className="px-4 py-2">Type</th><th className="px-4 py-2">Via</th><th className="px-4 py-2 text-right">Amount</th><th className="px-4 py-2">Status</th></tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-b border-slate-50">
                  <td className="px-4 py-2 text-xs text-slate-500">{o.createdAt.toLocaleString("en-GB")}</td>
                  <td className="px-4 py-2">{o.user.email}</td>
                  <td className="px-4 py-2">{o.product.name}{o.coupon && <span className="badge ml-1">{o.coupon.code}</span>}</td>
                  <td className="px-4 py-2 text-xs">{KIND[o.kind]}</td>
                  <td className="px-4 py-2 text-xs">{o.provider.toLowerCase()}</td>
                  <td className="px-4 py-2 text-right">{formatMoney(o.amount, o.currency)}</td>
                  <td className="px-4 py-2 text-xs" title={o.failureReason ?? undefined}>{o.status.toLowerCase()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <h2 className="mb-3 font-semibold">Subscriptions</h2>
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-100 text-left text-xs text-slate-500">
              <tr><th className="px-4 py-2">Student</th><th className="px-4 py-2">Product</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Period ends</th><th className="px-4 py-2">Failed attempts</th></tr>
            </thead>
            <tbody>
              {subs.map((s) => (
                <tr key={s.id} className="border-b border-slate-50">
                  <td className="px-4 py-2">{s.user.email}</td>
                  <td className="px-4 py-2">{s.product.name}</td>
                  <td className="px-4 py-2 text-xs">{s.status.toLowerCase().replace("_", " ")}</td>
                  <td className="px-4 py-2 text-xs">{s.currentPeriodEnd.toLocaleDateString("en-GB")}</td>
                  <td className="px-4 py-2 text-xs">{s.failedAttempts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
