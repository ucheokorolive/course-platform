import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Payment" };

export default async function SuccessPage({ searchParams }: PageProps<"/checkout/success">) {
  const user = await requireUser();
  const reference = String((await searchParams).reference ?? "");
  const order = await db.order.findFirst({
    where: { reference, userId: user.id },
    include: { product: { include: { courses: { include: { course: true } } } } },
  });
  if (!order) return <Message title="Order not found" />;

  if (order.status === "PAID" || order.status === "REFUNDED") {
    const first = order.product.courses[0]?.course;
    return (
      <Message title="You're in! 🎉" body={`Your access to ${order.product.name} is ready.`}>
        <Link href={first && order.product.courses.length === 1 ? `/learn/${first.slug}` : "/dashboard"} className="btn-primary">
          Start learning
        </Link>
      </Message>
    );
  }
  if (order.status === "FAILED") {
    return (
      <Message title="Payment didn't go through" body={order.failureReason ?? "Please try again."}>
        <Link href={`/checkout/${order.product.slug}`} className="btn-primary">Try again</Link>
      </Message>
    );
  }
  return (
    <Message title="Confirming your payment…" body="This usually takes a few seconds. Refresh this page in a moment.">
      <a href={`/checkout/callback?reference=${order.reference}`} className="btn-secondary">Check again</a>
    </Message>
  );
}

function Message({ title, body, children }: { title: string; body?: string; children?: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-lg px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {body && <p className="mt-2 text-slate-600">{body}</p>}
      <div className="mt-6">{children}</div>
    </main>
  );
}
