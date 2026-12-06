import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { ConfirmButton } from "@/components/confirm-button";
import {
  addLesson, addSection, deleteCourse, deleteSection, moveLesson, moveSection, renameSection, updateCourse,
} from "@/app/actions/admin";

export default async function EditCourse({ params }: PageProps<"/admin/courses/[id]">) {
  const { id } = await params;
  const course = await db.course.findUnique({
    where: { id },
    include: {
      sections: {
        orderBy: { position: "asc" },
        include: { lessons: { orderBy: { position: "asc" }, include: { quiz: { select: { id: true } }, _count: { select: { attachments: true } } } } },
      },
      products: { include: { product: true } },
    },
  });
  if (!course) notFound();

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <Link href="/admin/courses" className="text-sm text-slate-500 hover:text-slate-800">← Courses</Link>
          <h1 className="text-2xl font-semibold">{course.title}</h1>
        </div>
        <Link href={`/courses/${course.slug}`} className="btn-secondary" target="_blank">View page ↗</Link>
      </div>

      <form action={updateCourse.bind(null, course.id)} className="card space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label">Title</label><input name="title" defaultValue={course.title} className="input" required /></div>
          <div><label className="label">URL slug</label><input name="slug" defaultValue={course.slug} className="input" /></div>
        </div>
        <div><label className="label">Subtitle</label><input name="subtitle" defaultValue={course.subtitle} className="input" /></div>
        <div>
          <label className="label">Description (Markdown)</label>
          <textarea name="description" defaultValue={course.description} rows={6} className="input font-mono" />
        </div>
        <div><label className="label">Cover image URL</label><input name="coverUrl" defaultValue={course.coverUrl ?? ""} className="input" placeholder="https://…" /></div>
        <div className="flex flex-wrap gap-6 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="published" defaultChecked={course.published} /> Published</label>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="sequential" defaultChecked={course.sequential} />
            Lock lessons until earlier ones are completed
          </label>
        </div>
        <button className="btn-primary">Save course</button>
      </form>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Curriculum</h2>
        {course.sections.map((s, si) => (
          <div key={s.id} className="card p-0">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
              <form action={renameSection.bind(null, s.id)} className="flex flex-1 gap-2">
                <input name="title" defaultValue={s.title} className="input font-medium" />
                <button className="btn-secondary btn-sm">Rename</button>
              </form>
              <form action={moveSection.bind(null, s.id, "up")}><button className="btn-secondary btn-sm" disabled={si === 0}>↑</button></form>
              <form action={moveSection.bind(null, s.id, "down")}><button className="btn-secondary btn-sm" disabled={si === course.sections.length - 1}>↓</button></form>
              <form action={deleteSection.bind(null, s.id)}>
                <ConfirmButton message={`Delete "${s.title}" and all its lessons?`} className="btn-danger btn-sm">Delete</ConfirmButton>
              </form>
            </div>
            <ul>
              {s.lessons.map((l, li) => (
                <li key={l.id} className="flex items-center gap-2 border-b border-slate-50 px-4 py-2 text-sm">
                  <Link href={`/admin/lessons/${l.id}`} className="flex-1 hover:text-brand-600">{l.title}</Link>
                  {l.videoKey && <span className="badge">video</span>}
                  {l.quiz && <span className="badge">quiz</span>}
                  {l._count.attachments > 0 && <span className="badge">{l._count.attachments} files</span>}
                  {l.isPreview && <span className="badge bg-green-100 text-green-800">preview</span>}
                  {(l.dripDays != null || l.dripDate) && <span className="badge bg-amber-100 text-amber-800">drip</span>}
                  <form action={moveLesson.bind(null, l.id, "up")}><button className="btn-secondary btn-sm" disabled={li === 0}>↑</button></form>
                  <form action={moveLesson.bind(null, l.id, "down")}><button className="btn-secondary btn-sm" disabled={li === s.lessons.length - 1}>↓</button></form>
                </li>
              ))}
            </ul>
            <form action={addLesson.bind(null, s.id)} className="flex gap-2 px-4 py-3">
              <input name="title" className="input" placeholder="New lesson title" required />
              <button className="btn-secondary whitespace-nowrap">Add lesson</button>
            </form>
          </div>
        ))}
        <form action={addSection.bind(null, course.id)} className="card flex gap-2">
          <input name="title" className="input" placeholder="New section title" required />
          <button className="btn-primary whitespace-nowrap">Add section</button>
        </form>
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">Sold through</h2>
        {course.products.length === 0 ? (
          <p className="text-sm text-slate-600">
            No products include this course yet. <Link href="/admin/products" className="text-brand-600 underline">Create one</Link> to start selling.
          </p>
        ) : (
          <ul className="text-sm">
            {course.products.map(({ product }) => (
              <li key={product.id}><Link href={`/admin/products/${product.id}`} className="text-brand-600 hover:underline">{product.name}</Link></li>
            ))}
          </ul>
        )}
      </section>

      <form action={deleteCourse.bind(null, course.id)}>
        <ConfirmButton message="Delete this course permanently? Students will lose access." className="btn-danger">Delete course</ConfirmButton>
      </form>
    </div>
  );
}
