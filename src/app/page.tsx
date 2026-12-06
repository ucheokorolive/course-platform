import Link from "next/link";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { priceLabel } from "@/components/price";

export default async function Home() {
  const courses = await db.course.findMany({
    where: { published: true },
    orderBy: { createdAt: "desc" },
    include: {
      products: { include: { product: true } },
      sections: { select: { _count: { select: { lessons: true } } } },
    },
  });

  return (
    <main className="mx-auto max-w-6xl px-4 py-12">
      <section className="mb-12">
        <h1 className="text-4xl font-bold tracking-tight">{env.siteName}</h1>
        <p className="mt-3 max-w-2xl text-lg text-slate-600">Learn at your own pace with structured, hands-on courses.</p>
      </section>

      {courses.length === 0 ? (
        <p className="text-slate-500">No courses yet. Check back soon.</p>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => {
            const lessons = c.sections.reduce((n, s) => n + s._count.lessons, 0);
            const products = c.products.map((p) => p.product).filter((p) => p.active);
            const cheapest = products.sort((a, b) => a.amount - b.amount)[0];
            return (
              <Link key={c.id} href={`/courses/${c.slug}`} className="card group flex flex-col overflow-hidden p-0 hover:shadow-md">
                <div className="aspect-video bg-gradient-to-br from-brand-500 to-brand-700">
                  {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary external cover URLs */}
                  {c.coverUrl && <img src={c.coverUrl} alt="" className="h-full w-full object-cover" />}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h2 className="font-semibold group-hover:text-brand-600">{c.title}</h2>
                  {c.subtitle && <p className="mt-1 text-sm text-slate-600">{c.subtitle}</p>}
                  <div className="mt-auto flex items-center justify-between pt-4 text-sm">
                    <span className="text-slate-500">{lessons} lessons</span>
                    {cheapest && <span className="font-semibold">{priceLabel(cheapest)}</span>}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </main>
  );
}
