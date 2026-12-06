import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getCourseOutline } from "@/lib/access";
import { renderMarkdown } from "@/lib/markdown";
import { ProductCard } from "@/components/price";
import { LessonIcon, formatDuration } from "@/components/lesson-icon";
import { ProgressBar } from "@/components/progress-bar";

export default async function CoursePage({ params }: PageProps<"/courses/[slug]">) {
  const { slug } = await params;
  const user = await getCurrentUser();
  const course = await db.course.findUnique({
    where: { slug },
    include: { products: { include: { product: { include: { _count: { select: { courses: true } } } } } } },
  });
  if (!course || (!course.published && user?.role !== "ADMIN")) notFound();

  const outline = (await getCourseOutline(course.id, user))!;
  const products = course.products.map((p) => p.product).filter((p) => p.active);
  const firstOpen = outline.lessons.find((l) => l.state === "available" || l.state === "completed");

  return (
    <main className="mx-auto grid max-w-6xl gap-10 px-4 py-10 lg:grid-cols-[1fr_340px]">
      <div>
        {!course.published && <div className="badge mb-3 bg-amber-100 text-amber-800">Draft: only admins can see this</div>}
        <h1 className="text-3xl font-bold tracking-tight">{course.title}</h1>
        {course.subtitle && <p className="mt-2 text-lg text-slate-600">{course.subtitle}</p>}
        {course.description && (
          <div className="prose-lesson mt-6" dangerouslySetInnerHTML={{ __html: renderMarkdown(course.description) }} />
        )}

        <h2 className="mt-10 mb-4 text-xl font-semibold">Curriculum</h2>
        <div className="space-y-4">
          {outline.sections.map((s) => (
            <div key={s.id} className="card p-0">
              <div className="border-b border-slate-100 px-5 py-3 font-medium">{s.title}</div>
              <ul>
                {s.lessons.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 border-b border-slate-50 px-5 py-2.5 text-sm last:border-0">
                    <LessonIcon state={l.state} />
                    {l.state === "available" || l.state === "completed" ? (
                      <Link href={`/learn/${course.slug}/${l.id}`} className="hover:text-brand-600">{l.title}</Link>
                    ) : (
                      <span className="text-slate-600">{l.title}</span>
                    )}
                    {l.isPreview && !outline.hasAccess && <span className="badge bg-green-100 text-green-800">Free preview</span>}
                    <span className="ml-auto text-xs text-slate-400">{formatDuration(l.durationSec)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        {outline.hasAccess ? (
          <div className="card space-y-4">
            <div className="font-semibold">You&apos;re enrolled</div>
            <ProgressBar done={outline.completedCount} total={outline.total} />
            {firstOpen && (
              <Link href={`/learn/${course.slug}`} className="btn-primary w-full">
                {outline.completedCount ? "Continue learning" : "Start course"}
              </Link>
            )}
          </div>
        ) : products.length ? (
          products.map((p) => <ProductCard key={p.id} product={p} courseCount={p._count.courses} />)
        ) : (
          <div className="card text-sm text-slate-600">This course isn&apos;t on sale yet.</div>
        )}
      </aside>
    </main>
  );
}
