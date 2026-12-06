import Link from "next/link";
import { db } from "@/lib/db";
import { createCourse } from "@/app/actions/admin";

export default async function AdminCourses() {
  const courses = await db.course.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { sections: true, enrollments: true } } },
  });
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Courses</h1>
      <form action={createCourse} className="card flex gap-2">
        <input name="title" className="input" placeholder="New course title" required />
        <button className="btn-primary whitespace-nowrap">Create course</button>
      </form>
      <div className="card divide-y divide-slate-100 p-0">
        {courses.map((c) => (
          <Link key={c.id} href={`/admin/courses/${c.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-slate-50">
            <div>
              <div className="font-medium">{c.title}</div>
              <div className="text-xs text-slate-500">/{c.slug} · {c._count.sections} sections · {c._count.enrollments} enrollments</div>
            </div>
            <span className={`badge ${c.published ? "bg-green-100 text-green-800" : ""}`}>{c.published ? "Published" : "Draft"}</span>
          </Link>
        ))}
        {courses.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">No courses yet.</p>}
      </div>
    </div>
  );
}
