import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { ConfirmButton } from "@/components/confirm-button";
import { VideoPlayer } from "@/components/video-player";
import {
  deleteAttachment, deleteLesson, deleteLessonVideo, deleteQuestion, deleteQuiz, saveQuestion, saveQuizSettings,
  updateLesson, uploadAttachment,
} from "@/app/actions/admin";

export default async function EditLesson({ params, searchParams }: PageProps<"/admin/lessons/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const lesson = await db.lesson.findUnique({
    where: { id },
    include: {
      section: { include: { course: { include: { sections: { orderBy: { position: "asc" } } } } } },
      attachments: { orderBy: { createdAt: "asc" } },
      quiz: { include: { questions: { orderBy: { position: "asc" }, include: { options: { orderBy: { position: "asc" } } } } } },
    },
  });
  if (!lesson) notFound();
  const course = lesson.section.course;
  const dripMode = lesson.dripDate ? "date" : lesson.dripDays != null ? "days" : "none";

  return (
    <div className="space-y-8">
      <div>
        <Link href={`/admin/courses/${course.id}`} className="text-sm text-slate-500 hover:text-slate-800">← {course.title}</Link>
        <h1 className="text-2xl font-semibold">{lesson.title}</h1>
      </div>
      {sp.saved && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">Saved.</p>}
      {sp.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{String(sp.error)}</p>}

      <form action={updateLesson.bind(null, lesson.id)} className="card space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
          <div><label className="label">Title</label><input name="title" defaultValue={lesson.title} className="input" required /></div>
          <div>
            <label className="label">Section</label>
            <select name="sectionId" defaultValue={lesson.sectionId} className="input">
              {course.sections.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label className="label">Video</label>
          <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
            <input name="videoKey" defaultValue={lesson.videoKey ?? ""} className="input font-mono" placeholder="videos/my-lesson-ab12cd" />
            <input name="durationMin" type="number" step="0.1" min="0" defaultValue={lesson.durationSec ? (lesson.durationSec / 60).toFixed(1) : ""} className="input" placeholder="Minutes" />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Upload from your computer with <code className="rounded bg-slate-100 px-1">npm run video:upload -- my-video.mp4 --lesson {lesson.id}</code>.
            It encodes the video for streaming, uploads it to R2 and fills this in.
          </p>
        </div>

        <div>
          <label className="label">Lesson content (Markdown)</label>
          <textarea name="content" defaultValue={lesson.content} rows={12} className="input font-mono" />
        </div>

        <fieldset className="space-y-2">
          <legend className="label">Drip schedule</legend>
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="dripMode" value="none" defaultChecked={dripMode === "none"} /> Available immediately</label>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="dripMode" value="days" defaultChecked={dripMode === "days"} /> Unlock
            <input name="dripDays" type="number" min="0" defaultValue={lesson.dripDays ?? 7} className="input w-20" /> days after the student enrolls
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="dripMode" value="date" defaultChecked={dripMode === "date"} /> Unlock on
            <input name="dripDate" type="date" defaultValue={lesson.dripDate?.toISOString().slice(0, 10) ?? ""} className="input w-44" />
          </label>
        </fieldset>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isPreview" defaultChecked={lesson.isPreview} /> Free preview (anyone can watch this lesson)
        </label>

        <div className="flex gap-2">
          <button className="btn-primary">Save lesson</button>
          <Link href={`/learn/${course.slug}/${lesson.id}`} className="btn-secondary" target="_blank">Preview ↗</Link>
        </div>
      </form>

      {lesson.videoKey && (
        <section className="card space-y-3">
          <h2 className="font-semibold">Video preview</h2>
          <VideoPlayer src={`/api/video/${lesson.id}/index.m3u8`} />
          <form action={deleteLessonVideo.bind(null, lesson.id)}>
            <ConfirmButton message="Delete this video from storage?" className="btn-danger btn-sm">Delete video files</ConfirmButton>
          </form>
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="font-semibold">Attachments</h2>
        <ul className="space-y-1 text-sm">
          {lesson.attachments.map((a) => (
            <li key={a.id} className="flex items-center gap-3">
              <a href={`/api/files/${a.id}`} className="text-brand-600 hover:underline">📎 {a.fileName}</a>
              <span className="text-xs text-slate-400">{(a.sizeBytes / 1024 / 1024).toFixed(1)} MB</span>
              <form action={deleteAttachment.bind(null, a.id)}><button className="text-xs text-red-600 hover:underline cursor-pointer">Remove</button></form>
            </li>
          ))}
        </ul>
        <form action={uploadAttachment.bind(null, lesson.id)} className="flex items-center gap-2">
          <input type="file" name="file" required className="text-sm" />
          <button className="btn-secondary btn-sm">Upload</button>
        </form>
        <p className="text-xs text-slate-500">PDFs, worksheets, templates, up to 50 MB.</p>
      </section>

      <section id="quiz" className="card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Quiz</h2>
          {lesson.quiz && (
            <form action={deleteQuiz.bind(null, lesson.id)}>
              <ConfirmButton message="Delete the whole quiz?" className="btn-danger btn-sm">Remove quiz</ConfirmButton>
            </form>
          )}
        </div>
        <p className="text-sm text-slate-600">Students must pass the quiz to complete this lesson.</p>

        {lesson.quiz && (
          <form action={saveQuizSettings.bind(null, lesson.id)} className="flex items-center gap-2 text-sm">
            Pass mark <input name="passPercent" type="number" min="0" max="100" defaultValue={lesson.quiz.passPercent} className="input w-20" /> %
            <button className="btn-secondary btn-sm">Save</button>
          </form>
        )}

        {lesson.quiz?.questions.map((q, i) => (
          <details key={q.id} className="rounded-lg border border-slate-200 p-3">
            <summary className="cursor-pointer text-sm font-medium">{i + 1}. {q.prompt}</summary>
            <form action={saveQuestion.bind(null, lesson.id, q.id)} className="mt-3 space-y-2">
              <input name="prompt" defaultValue={q.prompt} className="input" required />
              <textarea name="options" rows={4} className="input font-mono"
                defaultValue={q.options.map((o) => `${o.isCorrect ? "*" : ""}${o.text}`).join("\n")} />
              <div className="flex gap-2">
                <button className="btn-secondary btn-sm">Save question</button>
              </div>
            </form>
            <form action={deleteQuestion.bind(null, q.id)} className="mt-2">
              <button className="text-xs text-red-600 hover:underline cursor-pointer">Delete question</button>
            </form>
          </details>
        ))}

        <form action={saveQuestion.bind(null, lesson.id, null)} className="space-y-2 rounded-lg bg-slate-50 p-3">
          <div className="text-sm font-medium">Add a question</div>
          <input name="prompt" className="input" placeholder="Question" required />
          <textarea name="options" rows={4} className="input font-mono" placeholder={"One option per line, * marks a correct answer\n*Paris\nLondon\nLagos"} required />
          <button className="btn-primary btn-sm">Add question</button>
        </form>
      </section>

      <form action={deleteLesson.bind(null, lesson.id)}>
        <ConfirmButton message="Delete this lesson?" className="btn-danger">Delete lesson</ConfirmButton>
      </form>
    </div>
  );
}
