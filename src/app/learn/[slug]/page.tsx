import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { canOpen, getCourseOutline } from "@/lib/access";

/** /learn/<course> → resume at the first unfinished lesson. */
export default async function LearnIndex({ params }: PageProps<"/learn/[slug]">) {
  const { slug } = await params;
  const user = await requireUser(`/learn/${slug}`);
  const course = await db.course.findUnique({ where: { slug }, select: { id: true } });
  if (!course) notFound();
  const outline = await getCourseOutline(course.id, user);
  const target =
    outline?.lessons.find((l) => l.state === "available") ?? outline?.lessons.find((l) => canOpen(l.state));
  redirect(target ? `/learn/${slug}/${target.id}` : `/courses/${slug}`);
}
