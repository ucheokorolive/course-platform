import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { updateProduct } from "@/app/actions/admin";
import { ProductForm } from "../product-form";

export default async function EditProduct({ params, searchParams }: PageProps<"/admin/products/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const [product, courses] = await Promise.all([
    db.product.findUnique({ where: { id }, include: { courses: true, _count: { select: { orders: { where: { status: "PAID" } } } } } }),
    db.course.findMany({ orderBy: { title: "asc" }, select: { id: true, title: true } }),
  ]);
  if (!product) notFound();
  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/products" className="text-sm text-slate-500 hover:text-slate-800">← Products</Link>
        <h1 className="text-2xl font-semibold">{product.name}</h1>
      </div>
      {sp.saved && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">Saved.</p>}
      <div className="card text-sm">
        Checkout link: <code className="rounded bg-slate-100 px-1.5 py-0.5">{env.appUrl}/checkout/{product.slug}</code>
        <span className="ml-3 text-slate-500">{product._count.orders} paid orders</span>
      </div>
      {product._count.orders > 0 && (
        <p className="text-sm text-amber-700">
          Price changes apply to new purchases and to existing subscribers&apos; next renewal.
        </p>
      )}
      <ProductForm action={updateProduct.bind(null, product.id)} product={product} courses={courses}
        selected={product.courses.map((c) => c.courseId)} submit="Save product" />
    </div>
  );
}
