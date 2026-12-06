import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { mockPaymentsEnabled } from "@/lib/env";
import { formatMoney } from "@/lib/money";
import { completeMockPayment } from "@/app/actions/checkout";

export default async function MockCheckout({ searchParams }: PageProps<"/checkout/mock">) {
  if (!mockPaymentsEnabled()) notFound();
  const user = await requireUser();
  const reference = String((await searchParams).reference ?? "");
  const order = await db.order.findFirst({ where: { reference, userId: user.id }, include: { product: true } });
  if (!order) notFound();
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <div className="card space-y-4 text-center">
        <div className="badge mx-auto bg-amber-100 text-amber-800">Test mode: no real money</div>
        <div className="font-semibold">{order.product.name}</div>
        <div className="text-3xl font-bold">{formatMoney(order.amount, order.currency)}</div>
        <form action={completeMockPayment.bind(null, reference, "success")}>
          <button className="btn-primary w-full">Simulate successful payment</button>
        </form>
        <form action={completeMockPayment.bind(null, reference, "failed")}>
          <button className="btn-danger w-full">Simulate failed payment</button>
        </form>
      </div>
    </main>
  );
}
