"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getLessonAccess } from "@/lib/access";

async function lessonUrl(lessonId: string) {
  const l = await db.lesson.findUnique({ where: { id: lessonId }, select: { section: { select: { course: { select: { slug: true } } } } } });
  return `/learn/${l?.section.course.slug}/${lessonId}`;
}

async function assertOpen(lessonId: string) {
  const user = await requireUser();
  const access = await getLessonAccess(lessonId, user);
  if (!access?.allowed) throw new Error("This lesson is locked");
  return { user, access };
}

export async function completeLesson(lessonId: string) {
  const { user, access } = await assertOpen(lessonId);
  const quiz = await db.quiz.findUnique({ where: { lessonId } });
  if (quiz) {
    const passed = await db.quizAttempt.findFirst({ where: { quizId: quiz.id, userId: user.id, passed: true } });
    if (!passed) throw new Error("Pass the quiz to complete this lesson");
  }
  await db.lessonProgress.upsert({
    where: { userId_lessonId: { userId: user.id, lessonId } },
    create: { userId: user.id, lessonId },
    update: {},
  });
  // Move on to the next lesson.
  const idx = access.outline.lessons.findIndex((l) => l.id === lessonId);
  const next = access.outline.lessons[idx + 1];
  revalidatePath("/", "layout");
  redirect(next ? `/learn/${access.outline.course.slug}/${next.id}` : `/learn/${access.outline.course.slug}/${lessonId}?finished=1`);
}

export async function uncompleteLesson(lessonId: string) {
  const user = await requireUser();
  await db.lessonProgress.deleteMany({ where: { userId: user.id, lessonId } });
  revalidatePath("/", "layout");
}

export async function submitQuiz(lessonId: string, formData: FormData) {
  const { user } = await assertOpen(lessonId);
  const quiz = await db.quiz.findUnique({
    where: { lessonId },
    include: { questions: { include: { options: true } } },
  });
  if (!quiz || quiz.questions.length === 0) return;

  const answers: Record<string, string[]> = {};
  let correct = 0;
  for (const q of quiz.questions) {
    const chosen = formData.getAll(`q_${q.id}`).map(String);
    answers[q.id] = chosen;
    const right = q.options.filter((o) => o.isCorrect).map((o) => o.id).sort();
    if (chosen.length === right.length && [...chosen].sort().every((id, i) => id === right[i])) correct++;
  }
  const score = Math.round((correct / quiz.questions.length) * 100);
  await db.quizAttempt.create({
    data: { quizId: quiz.id, userId: user.id, score, passed: score >= quiz.passPercent, answers },
  });
  revalidatePath("/", "layout");
  redirect(`${await lessonUrl(lessonId)}#quiz`);
}

export async function postComment(lessonId: string, formData: FormData) {
  const { user } = await assertOpen(lessonId);
  const body = String(formData.get("body") ?? "").trim().slice(0, 5000);
  const parentId = String(formData.get("parentId") ?? "") || null;
  if (!body) return;
  if (parentId) {
    // Replies stay one level deep: replying to a reply attaches to its parent.
    const parent = await db.comment.findFirst({ where: { id: parentId, lessonId } });
    if (!parent) return;
    await db.comment.create({ data: { lessonId, userId: user.id, body, parentId: parent.parentId ?? parent.id } });
  } else {
    await db.comment.create({ data: { lessonId, userId: user.id, body } });
  }
  revalidatePath("/", "layout");
  redirect(`${await lessonUrl(lessonId)}#discussion`);
}

export async function deleteComment(commentId: string) {
  const user = await requireUser();
  const comment = await db.comment.findUnique({ where: { id: commentId } });
  if (!comment || (comment.userId !== user.id && user.role !== "ADMIN")) return;
  await db.comment.delete({ where: { id: commentId } });
  revalidatePath("/", "layout");
}
