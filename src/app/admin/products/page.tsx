import Link from "next/link";
import { db } from "@/lib/db";
import { createProduct } from "@/app/actions/admin";
import { priceLabel } from "@/components/price";
import { ProductForm } from "./product-form";

export default async function AdminProducts() {
  const [products, courses] = await Promise.all([
    db.product.findMany({ orderBy: { createdAt: "desc" }, include: { courses: { include: { course: { select: { title: true } } } } } }),
    db.course.findMany({ orderBy: { title: "asc" }, select: { id: true, title: true } }),
  ]);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Products & pricing</h1>
      <p className="text-sm text-slate-600">
        A product is what students pay for. It can unlock one course or a bundle, for a one-time price or a subscription.
      </p>
      <div className="card divide-y divide-slate-100 p-0">
        {products.map((p) => (
          <Link key={p.id} href={`/admin/products/${p.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-slate-50">
            <div>
              <div className="font-medium">{p.name}</div>
              <div className="text-xs text-slate-500">{p.courses.map((c) => c.course.title).join(", ") || "No courses"}</div>
            </div>
            <div className="text-right text-sm">
              <div className="font-medium">{priceLabel(p)}</div>
              <div className="text-xs text-slate-500">
                {p.trialDays ? `${p.trialDays}-day trial · ` : ""}{p.active ? "On sale" : "Hidden"}
              </div>
            </div>
          </Link>
        ))}
        {products.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">No products yet.</p>}
      </div>
      <h2 className="text-lg font-semibold">New product</h2>
      <ProductForm action={createProduct} courses={courses} submit="Create product" />
    </div>
  );
}
