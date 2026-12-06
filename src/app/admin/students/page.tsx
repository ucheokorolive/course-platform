import { db } from "@/lib/db";
import { grantAccess, revokeEnrollment } from "@/app/actions/admin";

export default async function AdminStudents({ searchParams }: PageProps<"/admin/students">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const [students, courses] = await Promise.all([
    db.user.findMany({
      where: {
        role: "STUDENT",
        ...(q && { OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] }),
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        enrollments: { where: { revokedAt: null }, include: { course: { select: { title: true } } } },
        _count: { select: { progress: true } },
      },
    }),
    db.course.findMany({ orderBy: { title: "asc" }, select: { id: true, title: true } }),
  ]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Students</h1>
      {sp.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{String(sp.error)}</p>}
      {sp.granted && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">Access granted.</p>}

      <form action={grantAccess} className="card flex flex-wrap items-end gap-2">
        <div className="flex-1"><label className="label">Give free access: student email</label><input name="email" type="email" className="input" required /></div>
        <div className="flex-1">
          <label className="label">Course</label>
          <select name="courseId" className="input" required>{courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
        </div>
        <button className="btn-primary">Grant access</button>
      </form>

      <form className="flex gap-2">
        <input name="q" defaultValue={q} className="input" placeholder="Search by name or email" />
        <button className="btn-secondary">Search</button>
      </form>

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-100 text-left text-xs text-slate-500">
            <tr><th className="px-4 py-2">Student</th><th className="px-4 py-2">Courses</th><th className="px-4 py-2">Lessons done</th><th className="px-4 py-2">Joined</th></tr>
          </thead>
          <tbody>
            {students.map((s) => (
              <tr key={s.id} className="border-b border-slate-50 align-top">
                <td className="px-4 py-2.5">{s.name}<div className="text-xs text-slate-500">{s.email}</div></td>
                <td className="px-4 py-2.5">
                  {s.enrollments.map((e) => (
                    <div key={e.id} className="flex items-center gap-2 text-xs">
                      {e.course.title} <span className="badge">{e.source.toLowerCase()}</span>
                      {e.source === "MANUAL" && (
                        <form action={revokeEnrollment.bind(null, e.id)}><button className="text-red-600 hover:underline cursor-pointer">revoke</button></form>
                      )}
                    </div>
                  ))}
                </td>
                <td className="px-4 py-2.5">{s._count.progress}</td>
                <td className="px-4 py-2.5 text-xs text-slate-500">{s.createdAt.toLocaleDateString("en-GB")}</td>
              </tr>
            ))}
            {students.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-500">No students found.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
