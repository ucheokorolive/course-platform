import "server-only";
import { db } from "./db";
import type { CurrentUser } from "./auth";

const LIVE_SUB_STATUSES = ["TRIALING", "ACTIVE", "CANCELED"] as const;

/**
 * Returns the date a student's access to a course started (used for drip), or null if they
 * have no access. Admins always have access, with every drip date already reached.
 */
export async function getAccessStart(user: CurrentUser | null, courseId: string): Promise<Date | null> {
  if (!user) return null;
  if (user.role === "ADMIN") return new Date(0);
  const now = new Date();
  const enrollment = await db.enrollment.findFirst({
    where: {
      userId: user.id,
      courseId,
      revokedAt: null,
      OR: [
        { source: { in: ["PURCHASE", "MANUAL"] } },
        {
          source: "SUBSCRIPTION",
          subscription: {
            OR: [
              { status: { in: [...LIVE_SUB_STATUSES] }, currentPeriodEnd: { gt: now } },
              // Grace period while renewal retries are running.
              { status: "PAST_DUE" },
            ],
          },
        },
      ],
    },
    orderBy: { startedAt: "asc" },
    select: { startedAt: true },
  });
  return enrollment?.startedAt ?? null;
}

export type LessonState = "available" | "completed" | "drip" | "sequence" | "paywall";

export type OutlineLesson = {
  id: string;
  title: string;
  isPreview: boolean;
  hasVideo: boolean;
  hasQuiz: boolean;
  durationSec: number | null;
  state: LessonState;
  availableAt: Date | null;
};

export type Outline = Awaited<ReturnType<typeof getCourseOutline>>;

/** Curriculum with a per-lesson lock state for this user. */
export async function getCourseOutline(courseId: string, user: CurrentUser | null) {
  const course = await db.course.findUnique({
    where: { id: courseId },
    include: {
      sections: {
        orderBy: { position: "asc" },
        include: {
          lessons: {
            orderBy: { position: "asc" },
            select: {
              id: true, title: true, isPreview: true, videoKey: true, durationSec: true,
              dripDays: true, dripDate: true, quiz: { select: { id: true } },
            },
          },
        },
      },
    },
  });
  if (!course) return null;

  const accessStart = await getAccessStart(user, courseId);
  const completed = new Set<string>();
  if (user) {
    const rows = await db.lessonProgress.findMany({
      where: { userId: user.id, lesson: { section: { courseId } } },
      select: { lessonId: true },
    });
    rows.forEach((r) => completed.add(r.lessonId));
  }

  const now = Date.now();
  let allPreviousDone = true;
  let total = 0;
  const sections = course.sections.map((s) => ({
    id: s.id,
    title: s.title,
    lessons: s.lessons.map((l): OutlineLesson => {
      total++;
      const done = completed.has(l.id);
      let state: LessonState;
      let availableAt: Date | null = null;

      if (accessStart === null) {
        state = l.isPreview ? "available" : "paywall";
      } else {
        availableAt =
          l.dripDate ?? (l.dripDays != null ? new Date(accessStart.getTime() + l.dripDays * 86400_000) : null);
        const isAdmin = user?.role === "ADMIN";
        if (done) state = "completed";
        else if (!isAdmin && availableAt && availableAt.getTime() > now) state = "drip";
        else if (!isAdmin && course.sequential && !allPreviousDone) state = "sequence";
        else state = "available";
      }
      if (!done) allPreviousDone = false;

      return {
        id: l.id, title: l.title, isPreview: l.isPreview, hasVideo: Boolean(l.videoKey),
        hasQuiz: Boolean(l.quiz), durationSec: l.durationSec, state, availableAt,
      };
    }),
  }));

  const lessons = sections.flatMap((s) => s.lessons);
  return {
    course,
    sections,
    lessons,
    hasAccess: accessStart !== null,
    completedCount: lessons.filter((l) => l.state === "completed").length,
    total,
  };
}

export const canOpen = (state: LessonState) => state === "available" || state === "completed";

/** Lesson lookup + permission check used by the player, video and file routes. */
export async function getLessonAccess(lessonId: string, user: CurrentUser | null) {
  const lesson = await db.lesson.findUnique({
    where: { id: lessonId },
    select: { id: true, videoKey: true, section: { select: { courseId: true } } },
  });
  if (!lesson) return null;
  const outline = await getCourseOutline(lesson.section.courseId, user);
  const entry = outline?.lessons.find((l) => l.id === lessonId);
  if (!outline || !entry) return null;
  return { lesson, outline, entry, allowed: canOpen(entry.state) };
}
