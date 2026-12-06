"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { slugify } from "@/lib/slug";
import { parseMoney } from "@/lib/money";
import { deleteObject, deletePrefix, putObject } from "@/lib/storage";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const int = (fd: FormData, k: string) => {
  const v = str(fd, k);
  return v === "" ? null : Math.max(0, Math.floor(Number(v)));
};
const bool = (fd: FormData, k: string) => fd.get(k) === "on";
const done = () => revalidatePath("/", "layout");

async function uniqueSlug(base: string, exists: (slug: string) => Promise<boolean>) {
  let slug = slugify(base);
  for (let i = 2; await exists(slug); i++) slug = `${slugify(base)}-${i}`;
  return slug;
}

// ─── Courses ────────────────────────────────────────────────────────────────

export async function createCourse(fd: FormData) {
  await requireAdmin();
  const title = str(fd, "title") || "Untitled course";
  const slug = await uniqueSlug(title, async (s) => Boolean(await db.course.findUnique({ where: { slug: s } })));
  const course = await db.course.create({ data: { title, slug } });
  redirect(`/admin/courses/${course.id}`);
}

export async function updateCourse(id: string, fd: FormData) {
  await requireAdmin();
  const slug = slugify(str(fd, "slug") || str(fd, "title"));
  const clash = await db.course.findFirst({ where: { slug, NOT: { id } } });
  await db.course.update({
    where: { id },
    data: {
      title: str(fd, "title"),
      slug: clash ? `${slug}-${id.slice(-4)}` : slug,
      subtitle: str(fd, "subtitle"),
      description: str(fd, "description"),
      coverUrl: str(fd, "coverUrl") || null,
      published: bool(fd, "published"),
      sequential: bool(fd, "sequential"),
    },
  });
  done();
}

export async function deleteCourse(id: string) {
  await requireAdmin();
  await db.course.delete({ where: { id } });
  done();
  redirect("/admin/courses");
}

// ─── Sections ───────────────────────────────────────────────────────────────

export async function addSection(courseId: string, fd: FormData) {
  await requireAdmin();
  const last = await db.section.findFirst({ where: { courseId }, orderBy: { position: "desc" } });
  await db.section.create({ data: { courseId, title: str(fd, "title") || "New section", position: (last?.position ?? 0) + 1 } });
  done();
}

export async function renameSection(id: string, fd: FormData) {
  await requireAdmin();
  await db.section.update({ where: { id }, data: { title: str(fd, "title") } });
  done();
}

export async function deleteSection(id: string) {
  await requireAdmin();
  await db.section.delete({ where: { id } });
  done();
}

export async function moveSection(id: string, dir: "up" | "down") {
  await requireAdmin();
  const s = await db.section.findUniqueOrThrow({ where: { id } });
  const other = await db.section.findFirst({
    where: { courseId: s.courseId, position: dir === "up" ? { lt: s.position } : { gt: s.position } },
    orderBy: { position: dir === "up" ? "desc" : "asc" },
  });
  if (other) {
    await db.$transaction([
      db.section.update({ where: { id: s.id }, data: { position: other.position } }),
      db.section.update({ where: { id: other.id }, data: { position: s.position } }),
    ]);
  }
  done();
}

// ─── Lessons ────────────────────────────────────────────────────────────────

export async function addLesson(sectionId: string, fd: FormData) {
  await requireAdmin();
  const last = await db.lesson.findFirst({ where: { sectionId }, orderBy: { position: "desc" } });
  await db.lesson.create({ data: { sectionId, title: str(fd, "title") || "New lesson", position: (last?.position ?? 0) + 1 } });
  done();
}

export async function moveLesson(id: string, dir: "up" | "down") {
  await requireAdmin();
  const l = await db.lesson.findUniqueOrThrow({ where: { id } });
  const other = await db.lesson.findFirst({
    where: { sectionId: l.sectionId, position: dir === "up" ? { lt: l.position } : { gt: l.position } },
    orderBy: { position: dir === "up" ? "desc" : "asc" },
  });
  if (other) {
    await db.$transaction([
      db.lesson.update({ where: { id: l.id }, data: { position: other.position } }),
      db.lesson.update({ where: { id: other.id }, data: { position: l.position } }),
    ]);
  }
  done();
}

export async function updateLesson(id: string, fd: FormData) {
  await requireAdmin();
  const dripMode = str(fd, "dripMode");
  const dripDate = str(fd, "dripDate");
  await db.lesson.update({
    where: { id },
    data: {
      title: str(fd, "title"),
      content: str(fd, "content"),
      videoKey: str(fd, "videoKey") || null,
      durationSec: int(fd, "durationMin") != null ? Math.round(Number(str(fd, "durationMin")) * 60) : null,
      isPreview: bool(fd, "isPreview"),
      sectionId: str(fd, "sectionId") || undefined,
      dripDays: dripMode === "days" ? int(fd, "dripDays") : null,
      dripDate: dripMode === "date" && dripDate ? new Date(`${dripDate}T00:00:00`) : null,
    },
  });
  done();
  redirect(`/admin/lessons/${id}?saved=1`);
}

export async function deleteLesson(id: string) {
  await requireAdmin();
  const lesson = await db.lesson.delete({
    where: { id },
    include: { attachments: true, section: { select: { courseId: true } } },
  });
  await Promise.all(lesson.attachments.map((a) => deleteObject(a.key).catch(() => {})));
  done();
  redirect(`/admin/courses/${lesson.section.courseId}`);
}

const MAX_ATTACHMENT = 50 * 1024 * 1024;

export async function uploadAttachment(lessonId: string, fd: FormData) {
  await requireAdmin();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return;
  if (file.size > MAX_ATTACHMENT) redirect(`/admin/lessons/${lessonId}?error=${encodeURIComponent("Files must be under 50 MB")}`);
  const safeName = file.name.replace(/[^\w.\- ]+/g, "_");
  const key = `attachments/${lessonId}/${randomBytes(6).toString("hex")}-${safeName}`;
  await putObject(key, new Uint8Array(await file.arrayBuffer()), file.type || "application/octet-stream");
  await db.attachment.create({
    data: { lessonId, fileName: file.name, key, sizeBytes: file.size, mimeType: file.type || "application/octet-stream" },
  });
  done();
}

export async function deleteAttachment(id: string) {
  await requireAdmin();
  const a = await db.attachment.delete({ where: { id } });
  await deleteObject(a.key).catch(() => {});
  done();
}

export async function deleteLessonVideo(lessonId: string) {
  await requireAdmin();
  const l = await db.lesson.findUniqueOrThrow({ where: { id: lessonId } });
  if (l.videoKey) await deletePrefix(`${l.videoKey.replace(/\/$/, "")}/`).catch(() => {});
  await db.lesson.update({ where: { id: lessonId }, data: { videoKey: null, durationSec: null } });
  done();
}

// ─── Quizzes ────────────────────────────────────────────────────────────────

/** Options are entered one per line; prefix correct answers with "*". */
function parseOptions(text: string) {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l, i) => ({ text: l.replace(/^\*\s*/, ""), isCorrect: l.startsWith("*"), position: i }));
}

export async function saveQuizSettings(lessonId: string, fd: FormData) {
  await requireAdmin();
  const passPercent = Math.min(100, Math.max(0, int(fd, "passPercent") ?? 70));
  await db.quiz.upsert({ where: { lessonId }, create: { lessonId, passPercent }, update: { passPercent } });
  done();
}

export async function deleteQuiz(lessonId: string) {
  await requireAdmin();
  await db.quiz.deleteMany({ where: { lessonId } });
  done();
}

export async function saveQuestion(lessonId: string, questionId: string | null, fd: FormData) {
  await requireAdmin();
  const prompt = str(fd, "prompt");
  const options = parseOptions(str(fd, "options"));
  if (!prompt || options.length < 2 || !options.some((o) => o.isCorrect)) {
    redirect(`/admin/lessons/${lessonId}?error=${encodeURIComponent("A question needs a prompt, at least 2 options and one correct answer (prefix it with *)")}#quiz`);
  }
  const quiz = await db.quiz.upsert({ where: { lessonId }, create: { lessonId }, update: {} });
  if (questionId) {
    await db.$transaction([
      db.quizOption.deleteMany({ where: { questionId } }),
      db.quizQuestion.update({ where: { id: questionId }, data: { prompt, options: { create: options } } }),
    ]);
  } else {
    const count = await db.quizQuestion.count({ where: { quizId: quiz.id } });
    await db.quizQuestion.create({ data: { quizId: quiz.id, prompt, position: count + 1, options: { create: options } } });
  }
  done();
  redirect(`/admin/lessons/${lessonId}#quiz`);
}

export async function deleteQuestion(id: string) {
  await requireAdmin();
  await db.quizQuestion.delete({ where: { id } });
  done();
}

// ─── Products ───────────────────────────────────────────────────────────────

function productData(fd: FormData) {
  const priceType = str(fd, "priceType") === "SUBSCRIPTION" ? "SUBSCRIPTION" : "ONE_TIME";
  return {
    name: str(fd, "name") || "Untitled product",
    description: str(fd, "description"),
    priceType,
    amount: parseMoney(str(fd, "amount") || "0"),
    currency: (str(fd, "currency") || "NGN").toUpperCase(),
    interval: priceType === "SUBSCRIPTION" ? ((str(fd, "interval") || "MONTHLY") as "MONTHLY" | "QUARTERLY" | "YEARLY") : null,
    trialDays: priceType === "SUBSCRIPTION" ? int(fd, "trialDays") ?? 0 : 0,
    active: bool(fd, "active"),
  } as const;
}

export async function createProduct(fd: FormData) {
  await requireAdmin();
  const data = productData(fd);
  const slug = await uniqueSlug(data.name, async (s) => Boolean(await db.product.findUnique({ where: { slug: s } })));
  const courseIds = fd.getAll("courseIds").map(String);
  const p = await db.product.create({
    data: { ...data, slug, courses: { create: courseIds.map((courseId) => ({ courseId })) } },
  });
  done();
  redirect(`/admin/products/${p.id}`);
}

export async function updateProduct(id: string, fd: FormData) {
  await requireAdmin();
  const courseIds = fd.getAll("courseIds").map(String);
  await db.$transaction([
    db.productCourse.deleteMany({ where: { productId: id } }),
    db.product.update({
      where: { id },
      data: { ...productData(fd), courses: { create: courseIds.map((courseId) => ({ courseId })) } },
    }),
  ]);
  done();
  redirect(`/admin/products/${id}?saved=1`);
}

// ─── Coupons ────────────────────────────────────────────────────────────────

export async function createCoupon(fd: FormData) {
  await requireAdmin();
  const code = str(fd, "code").toUpperCase().replace(/\s+/g, "");
  const discountType = str(fd, "discountType") === "FIXED" ? "FIXED" : "PERCENT";
  const raw = str(fd, "value");
  const value = discountType === "PERCENT" ? Math.min(100, Math.max(1, Math.round(Number(raw)))) : parseMoney(raw);
  if (!code || !value) redirect(`/admin/coupons?error=${encodeURIComponent("Enter a code and a discount")}`);
  if (await db.coupon.findUnique({ where: { code } })) redirect(`/admin/coupons?error=${encodeURIComponent("That code already exists")}`);
  const expires = str(fd, "expiresAt");
  const duration = str(fd, "durationCycles");
  await db.coupon.create({
    data: {
      code,
      discountType,
      value,
      maxRedemptions: int(fd, "maxRedemptions"),
      expiresAt: expires ? new Date(`${expires}T23:59:59`) : null,
      durationCycles: duration === "forever" ? null : Math.max(1, Number(duration) || 1),
      products: { create: fd.getAll("productIds").map((productId) => ({ productId: String(productId) })) },
    },
  });
  done();
}

export async function toggleCoupon(id: string) {
  await requireAdmin();
  const c = await db.coupon.findUniqueOrThrow({ where: { id } });
  await db.coupon.update({ where: { id }, data: { active: !c.active } });
  done();
}

// ─── Students ───────────────────────────────────────────────────────────────

export async function grantAccess(fd: FormData) {
  await requireAdmin();
  const email = str(fd, "email").toLowerCase();
  const courseId = str(fd, "courseId");
  const user = await db.user.findUnique({ where: { email } });
  if (!user) redirect(`/admin/students?error=${encodeURIComponent(`No account for ${email}. Ask them to sign up first.`)}`);
  const existing = await db.enrollment.findFirst({ where: { userId: user!.id, courseId, source: "MANUAL", revokedAt: null } });
  if (!existing) await db.enrollment.create({ data: { userId: user!.id, courseId, source: "MANUAL" } });
  done();
  redirect(`/admin/students?granted=1`);
}

export async function revokeEnrollment(id: string) {
  await requireAdmin();
  await db.enrollment.update({ where: { id }, data: { revokedAt: new Date() } });
  done();
}
