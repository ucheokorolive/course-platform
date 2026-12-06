import type { QuizAttempt } from "@prisma/client";
import { submitQuiz } from "@/app/actions/learn";

type QuizData = {
  passPercent: number;
  questions: { id: string; prompt: string; options: { id: string; text: string; isCorrect: boolean }[] }[];
};

export function Quiz({ lessonId, quiz, lastAttempt }: { lessonId: string; quiz: QuizData; lastAttempt: QuizAttempt | null }) {
  const previous = (lastAttempt?.answers ?? {}) as Record<string, string[]>;
  return (
    <section id="quiz" className="card">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-semibold">Quiz</h2>
        <span className="text-xs text-slate-500">Pass mark: {quiz.passPercent}%</span>
      </div>
      {lastAttempt && (
        <div className={`mb-4 rounded-lg px-4 py-3 text-sm ${lastAttempt.passed ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-800"}`}>
          Last attempt: <strong>{lastAttempt.score}%</strong>, {lastAttempt.passed ? "passed ✓" : "not passed yet. Review the lesson and try again."}
        </div>
      )}
      <form action={submitQuiz.bind(null, lessonId)} className="space-y-6">
        {quiz.questions.map((q, i) => {
          const multi = q.options.filter((o) => o.isCorrect).length > 1;
          return (
            <fieldset key={q.id}>
              <legend className="mb-2 text-sm font-medium">
                {i + 1}. {q.prompt} {multi && <span className="text-xs font-normal text-slate-500">(select all that apply)</span>}
              </legend>
              <div className="space-y-1.5">
                {q.options.map((o) => (
                  <label key={o.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50">
                    <input type={multi ? "checkbox" : "radio"} name={`q_${q.id}`} value={o.id} required={!multi}
                      defaultChecked={previous[q.id]?.includes(o.id)} />
                    {o.text}
                  </label>
                ))}
              </div>
            </fieldset>
          );
        })}
        <button className="btn-primary">{lastAttempt ? "Submit again" : "Submit answers"}</button>
      </form>
    </section>
  );
}
