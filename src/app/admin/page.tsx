import Link from "next/link";
import { io } from "next/cache";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { formatMoney } from "@/lib/money";

const daysAgo = (n: number) => new Date(Date.now() - n * 86400_000);

export default async function AdminHome() {
  await io();
  const since = daysAgo(30);
  const [revenue, students, activeSubs, enrollments, recent, courses] = await Promise.all([
    db.order.aggregate({ where: { status: "PAID", paidAt: { gte: since }, currency: env.currency }, _sum: { amount: true } }),
    db.user.count({ where: { role: "STUDENT" } }),
    db.subscription.count({ where: { status: { in: ["ACTIVE", "TRIALING", "PAST_DUE"] } } }),
    db.enrollment.count({ where: { revokedAt: null } }),
    db.order.findMany({ where: { status: "PAID", amount: { gt: 0 } }, orderBy: { paidAt: "desc" }, take: 8, include: { user: true, product: true } }),
    db.course.count(),
  ]);

  const stats = [
    ["Revenue (30 days)", formatMoney(revenue._sum.amount ?? 0, env.currency)],
    ["Students", students],
    ["Active subscriptions", activeSubs],
    ["Enrollments", enrollments],
  ];

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">Overview</h1>
      {courses === 0 && (
        <div className="card border-brand-200 bg-brand-50">
          <div className="font-medium">Welcome! Let&apos;s set up your school.</div>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-700">
            <li><Link className="text-brand-600 underline" href="/admin/courses">Create a course</Link> and add sections and lessons.</li>
            <li><Link className="text-brand-600 underline" href="/admin/products">Create a product</Link> to set a price (one-time or subscription).</li>
            <li>Publish the course, and share the link.</li>
          </ol>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="card">
            <div className="text-sm text-slate-500">{label}</div>
            <div className="mt-1 text-2xl font-semibold">{value}</div>
          </div>
        ))}
      </div>
      <section>
        <h2 className="mb-3 font-semibold">Recent sales</h2>
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <tbody>
              {recent.map((o) => (
                <tr key={o.id} className="border-b border-slate-100 last:border-0">
                  <td className="px-4 py-2.5">{o.user.name}<div className="text-xs text-slate-500">{o.user.email}</div></td>
                  <td className="px-4 py-2.5">{o.product.name}</td>
                  <td className="px-4 py-2.5 text-right font-medium">{formatMoney(o.amount, o.currency)}</td>
                  <td className="px-4 py-2.5 text-right text-xs text-slate-500">{o.paidAt?.toLocaleDateString("en-GB")}</td>
                </tr>
              ))}
              {recent.length === 0 && <tr><td className="px-4 py-6 text-center text-slate-500">No sales yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
