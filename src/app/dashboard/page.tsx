import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getCourseOutline } from "@/lib/access";
import { ProgressBar } from "@/components/progress-bar";

export const metadata = { title: "My learning" };

export default async function Dashboard() {
  const user = await requireUser("/dashboard");
  const courseIds =
    user.role === "ADMIN"
      ? (await db.course.findMany({ select: { id: true } })).map((c) => c.id)
      : [...new Set((await db.enrollment.findMany({ where: { userId: user.id, revokedAt: null }, select: { courseId: true } })).map((e) => e.courseId))];

  const outlines = (await Promise.all(courseIds.map((id) => getCourseOutline(id, user)))).filter(
    (o): o is NonNullable<typeof o> => Boolean(o?.hasAccess),
  );

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="mb-6 text-2xl font-semibold">My learning</h1>
      {outlines.length === 0 ? (
        <div className="card text-slate-600">
          You aren&apos;t enrolled in any courses yet. <Link href="/" className="text-brand-600 hover:underline">Browse courses →</Link>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {outlines.map((o) => (
            <div key={o.course.id} className="card flex flex-col gap-4">
              <div>
                <h2 className="font-semibold">{o.course.title}</h2>
                {o.course.subtitle && <p className="mt-1 text-sm text-slate-600">{o.course.subtitle}</p>}
              </div>
              <ProgressBar done={o.completedCount} total={o.total} />
              <Link href={`/learn/${o.course.slug}`} className="btn-primary mt-auto">
                {o.completedCount === o.total && o.total > 0 ? "Review" : o.completedCount ? "Continue" : "Start"}
              </Link>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
