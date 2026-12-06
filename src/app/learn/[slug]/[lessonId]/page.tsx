import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getLessonAccess } from "@/lib/access";
import { renderMarkdown } from "@/lib/markdown";
import { VideoPlayer } from "@/components/video-player";
import { LessonIcon, stateHint } from "@/components/lesson-icon";
import { ProgressBar } from "@/components/progress-bar";
import { completeLesson, uncompleteLesson } from "@/app/actions/learn";
import { Quiz } from "./quiz";
import { Discussion } from "./discussion";

export default async function LessonPage({ params, searchParams }: PageProps<"/learn/[slug]/[lessonId]">) {
  const { slug, lessonId } = await params;
  const sp = await searchParams;
  const user = await getCurrentUser();
  const access = await getLessonAccess(lessonId, user);
  if (!access || access.outline.course.slug !== slug) notFound();
  const { outline, entry, allowed } = access;
  if (!user && !allowed) redirect(`/login?next=/learn/${slug}/${lessonId}`);

  const lesson = await db.lesson.findUniqueOrThrow({
    where: { id: lessonId },
    include: {
      attachments: { orderBy: { createdAt: "asc" } },
      section: { select: { title: true } },
      quiz: { include: { questions: { orderBy: { position: "asc" }, include: { options: { orderBy: { position: "asc" } } } } } },
    },
  });

  const idx = outline.lessons.findIndex((l) => l.id === lessonId);
  const prev = outline.lessons[idx - 1];
  const next = outline.lessons[idx + 1];
  const completed = entry.state === "completed";

  const lastAttempt =
    user && lesson.quiz
      ? await db.quizAttempt.findFirst({ where: { quizId: lesson.quiz.id, userId: user.id }, orderBy: { createdAt: "desc" } })
      : null;
  const quizPassed =
    user && lesson.quiz
      ? Boolean(await db.quizAttempt.findFirst({ where: { quizId: lesson.quiz.id, userId: user.id, passed: true } }))
      : true;

  return (
    <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[300px_1fr]">
      {/* Curriculum sidebar */}
      <aside className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto">
        <Link href={`/courses/${slug}`} className="text-sm text-slate-500 hover:text-slate-800">← {outline.course.title}</Link>
        {outline.hasAccess && <div className="mt-3"><ProgressBar done={outline.completedCount} total={outline.total} /></div>}
        <nav className="mt-4 space-y-4">
          {outline.sections.map((s) => (
            <div key={s.id}>
              <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{s.title}</div>
              <ul className="space-y-0.5">
                {s.lessons.map((l) => {
                  const open = l.state === "available" || l.state === "completed";
                  const active = l.id === lessonId;
                  const cls = `flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${active ? "bg-brand-50 font-medium text-brand-700" : open ? "hover:bg-slate-100" : "text-slate-400"}`;
                  return (
                    <li key={l.id}>
                      {open ? (
                        <Link href={`/learn/${slug}/${l.id}`} className={cls}><LessonIcon state={l.state} />{l.title}</Link>
                      ) : (
                        <span className={cls} title={stateHint(l.state, l.availableAt) ?? undefined}><LessonIcon state={l.state} />{l.title}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </aside>

      <main className="min-w-0">
        <div className="text-sm text-slate-500">{lesson.section.title}</div>
        <h1 className="mt-1 mb-4 text-2xl font-semibold">{lesson.title}</h1>

        {sp.finished && (
          <div className="mb-4 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">🎉 You&apos;ve reached the end of the course. Great work!</div>
        )}

        {!allowed ? (
          <div className="card text-center">
            <div className="text-3xl">{entry.state === "drip" ? "⏱" : "🔒"}</div>
            <p className="mt-2 font-medium">{stateHint(entry.state, entry.availableAt)}</p>
            {entry.state === "paywall" && <Link href={`/courses/${slug}`} className="btn-primary mt-4">See enrollment options</Link>}
          </div>
        ) : (
          <div className="space-y-6">
            {lesson.videoKey && <VideoPlayer src={`/api/video/${lesson.id}/index.m3u8`} />}

            {lesson.content && (
              <div className="card prose-lesson" dangerouslySetInnerHTML={{ __html: renderMarkdown(lesson.content) }} />
            )}

            {lesson.attachments.length > 0 && (
              <div className="card">
                <h2 className="mb-3 font-semibold">Resources</h2>
                <ul className="space-y-2">
                  {lesson.attachments.map((a) => (
                    <li key={a.id}>
                      <a href={`/api/files/${a.id}`} className="flex items-center gap-2 text-sm text-brand-600 hover:underline">
                        📎 {a.fileName} <span className="text-xs text-slate-400">({(a.sizeBytes / 1024 / 1024).toFixed(1)} MB)</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {lesson.quiz && lesson.quiz.questions.length > 0 && user && (
              <Quiz lessonId={lesson.id} quiz={lesson.quiz} lastAttempt={lastAttempt} />
            )}

            {/* Completion + navigation */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
              {prev && (prev.state === "available" || prev.state === "completed") ? (
                <Link href={`/learn/${slug}/${prev.id}`} className="btn-secondary">← Previous</Link>
              ) : <span />}
              {user && outline.hasAccess && (
                completed ? (
                  <form action={uncompleteLesson.bind(null, lesson.id)} className="flex items-center gap-3">
                    <span className="text-sm font-medium text-green-700">✓ Completed</span>
                    <button className="text-xs text-slate-500 hover:underline cursor-pointer">Mark incomplete</button>
                  </form>
                ) : (
                  <form action={completeLesson.bind(null, lesson.id)}>
                    <button className="btn-primary" disabled={!quizPassed} title={quizPassed ? undefined : "Pass the quiz first"}>
                      {quizPassed ? (next ? "Complete & continue →" : "Complete course") : "Pass the quiz to continue"}
                    </button>
                  </form>
                )
              )}
              {next && (next.state === "available" || next.state === "completed") && completed && (
                <Link href={`/learn/${slug}/${next.id}`} className="btn-secondary">Next →</Link>
              )}
            </div>

            <Discussion lessonId={lesson.id} user={user} />
          </div>
        )}
      </main>
    </div>
  );
}
