import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { priceLabel } from "@/components/price";
import { cancelSub, resumeSub } from "@/app/actions/account";

export const metadata = { title: "Account" };

const fmtDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

const STATUS: Record<string, [string, string]> = {
  TRIALING: ["Free trial", "bg-blue-100 text-blue-800"],
  ACTIVE: ["Active", "bg-green-100 text-green-800"],
  PAST_DUE: ["Payment failed", "bg-red-100 text-red-800"],
  CANCELED: ["Cancelled", "bg-amber-100 text-amber-800"],
  EXPIRED: ["Ended", "bg-slate-100 text-slate-600"],
};

export default async function AccountPage() {
  const user = await requireUser("/account");
  const [subs, orders] = await Promise.all([
    db.subscription.findMany({ where: { userId: user.id }, include: { product: true }, orderBy: { createdAt: "desc" } }),
    db.order.findMany({
      where: { userId: user.id, status: { in: ["PAID", "REFUNDED", "FAILED"] } },
      include: { product: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  return (
    <main className="mx-auto max-w-3xl space-y-8 px-4 py-10">
      <div>
        <h1 className="text-2xl font-semibold">Account</h1>
        <p className="text-sm text-slate-600">{user.name} · {user.email}</p>
      </div>

      <section>
        <h2 className="mb-3 font-semibold">Subscriptions</h2>
        {subs.length === 0 ? (
          <p className="text-sm text-slate-500">No subscriptions.</p>
        ) : (
          <div className="space-y-3">
            {subs.map((s) => {
              const [label, cls] = STATUS[s.status];
              return (
                <div key={s.id} className="card flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 font-medium">
                      {s.product.name} <span className={`badge ${cls}`}>{label}</span>
                    </div>
                    <div className="mt-1 text-sm text-slate-600">
                      {priceLabel(s.product)}
                      {s.cardLast4 && ` · card •••• ${s.cardLast4}`}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {s.status === "TRIALING" && `Trial ends ${fmtDate(s.currentPeriodEnd)}, then you'll be charged.`}
                      {s.status === "ACTIVE" && `Renews ${fmtDate(s.currentPeriodEnd)}`}
                      {s.status === "CANCELED" && `Access until ${fmtDate(s.currentPeriodEnd)}. Won't renew.`}
                      {s.status === "PAST_DUE" && s.nextRetryAt && `We'll retry your card on ${fmtDate(s.nextRetryAt)}.`}
                    </div>
                  </div>
                  {(s.status === "ACTIVE" || s.status === "TRIALING" || s.status === "PAST_DUE") && (
                    <form action={cancelSub.bind(null, s.id)}>
                      <button className="btn-danger btn-sm">Cancel subscription</button>
                    </form>
                  )}
                  {s.status === "CANCELED" && s.currentPeriodEnd > new Date() && (
                    <form action={resumeSub.bind(null, s.id)}>
                      <button className="btn-secondary btn-sm">Resume</button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-semibold">Payment history</h2>
        {orders.length === 0 ? (
          <p className="text-sm text-slate-500">No payments yet.</p>
        ) : (
          <div className="card overflow-x-auto p-0">
            <table className="w-full text-sm">
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-2.5 text-slate-500">{fmtDate(o.createdAt)}</td>
                    <td className="px-4 py-2.5">
                      {o.product.name}
                      {o.kind === "TRIAL_VERIFICATION" && <span className="text-slate-500"> (card verification)</span>}
                      {o.kind === "RENEWAL" && <span className="text-slate-500"> (renewal)</span>}
                    </td>
                    <td className="px-4 py-2.5 text-right">{formatMoney(o.amount, o.currency)}</td>
                    <td className="px-4 py-2.5 text-right text-xs">
                      {o.status === "PAID" ? "Paid" : o.status === "REFUNDED" ? "Refunded" : "Failed"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
