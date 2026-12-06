/** Demo content so you can click around: `npm run db:seed`. Safe to run more than once. */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  if (await db.course.findUnique({ where: { slug: "digital-marketing-foundations" } })) {
    console.log("Demo content already exists, skipping.");
    return;
  }

  const course = await db.course.create({
    data: {
      slug: "digital-marketing-foundations",
      title: "Digital Marketing Foundations",
      subtitle: "Go from zero to running profitable campaigns in 4 weeks",
      description:
        "## What you'll learn\n\n- Find and understand your ideal customer\n- Build content that sells without being salesy\n- Run your first paid ads on a small budget\n\nThis course is **self-paced**, with new modules unlocking weekly.",
      published: true,
      sequential: true,
      sections: {
        create: [
          {
            title: "Getting started",
            position: 1,
            lessons: {
              create: [
                { title: "Welcome & how this course works", position: 1, isPreview: true, durationSec: 240,
                  content: "Welcome! 👋\n\nIn this course you'll build a complete marketing plan, step by step.\n\n> Tip: Complete each lesson in order. Later lessons build on earlier ones." },
                { title: "Defining your ideal customer", position: 2, durationSec: 720,
                  content: "## The customer avatar\n\nAnswer these questions:\n\n1. Who are they?\n2. What keeps them up at night?\n3. Where do they hang out online?\n\nDownload the worksheet below and fill it in." },
              ],
            },
          },
          {
            title: "Content that converts",
            position: 2,
            lessons: {
              create: [
                { title: "The content pillars framework", position: 1, dripDays: 7, durationSec: 900,
                  content: "Pick **3–5 pillars** your brand will always talk about." },
                { title: "Writing hooks that stop the scroll", position: 2, dripDays: 7, durationSec: 600,
                  content: "A hook has one job: earn the next 3 seconds." },
              ],
            },
          },
          {
            title: "Paid ads on a budget",
            position: 3,
            lessons: {
              create: [
                { title: "Your first ₦10,000 campaign", position: 1, dripDays: 14, durationSec: 1100,
                  content: "We'll set up a simple campaign with a tight audience and one clear offer." },
                { title: "Reading your results", position: 2, dripDays: 14, durationSec: 800,
                  content: "CTR, CPC, CPA: what they mean and which ones matter." },
              ],
            },
          },
        ],
      },
    },
    include: { sections: { include: { lessons: true } } },
  });

  const avatarLesson = course.sections[0].lessons.find((l) => l.position === 2)!;
  await db.quiz.create({
    data: {
      lessonId: avatarLesson.id,
      passPercent: 50,
      questions: {
        create: [
          { prompt: "What is a customer avatar?", position: 1, options: { create: [
            { text: "A detailed profile of your ideal customer", isCorrect: true, position: 0 },
            { text: "Your brand logo", position: 1 },
            { text: "A social media profile picture", position: 2 },
          ] } },
          { prompt: "Which of these belong in a customer avatar? (select all)", position: 2, options: { create: [
            { text: "Their biggest frustrations", isCorrect: true, position: 0 },
            { text: "Where they spend time online", isCorrect: true, position: 1 },
            { text: "Your competitor's prices", position: 2 },
          ] } },
        ],
      },
    },
  });

  const mini = await db.course.create({
    data: {
      slug: "instagram-growth-mini-course",
      title: "Instagram Growth Mini-Course",
      subtitle: "A quick, practical playbook for your first 1,000 followers",
      published: true,
      sections: { create: [{ title: "The playbook", position: 1, lessons: { create: [
        { title: "Optimising your profile", position: 1, isPreview: true, content: "Your bio is a landing page." },
        { title: "A 30-day posting plan", position: 2, content: "Consistency beats intensity." },
      ] } }] },
    },
  });

  await db.product.create({
    data: { slug: "dmf-lifetime", name: "Digital Marketing Foundations: Lifetime", description: "Pay once, keep forever",
      priceType: "ONE_TIME", amount: 25_000_00, currency: "NGN", courses: { create: [{ courseId: course.id }] } },
  });
  await db.product.create({
    data: { slug: "all-access-monthly", name: "All-Access Membership", description: "Every course, plus new ones as they launch",
      priceType: "SUBSCRIPTION", amount: 5_000_00, currency: "NGN", interval: "MONTHLY", trialDays: 7,
      courses: { create: [{ courseId: course.id }, { courseId: mini.id }] } },
  });
  await db.product.create({
    data: { slug: "instagram-mini", name: "Instagram Growth Mini-Course", priceType: "ONE_TIME", amount: 7_500_00,
      currency: "NGN", courses: { create: [{ courseId: mini.id }] } },
  });
  await db.coupon.create({ data: { code: "LAUNCH20", discountType: "PERCENT", value: 20, durationCycles: 1 } });
  await db.coupon.create({ data: { code: "FREEPASS", discountType: "PERCENT", value: 100, maxRedemptions: 5 } });

  console.log("✓ Seeded 2 courses, 3 products and coupons LAUNCH20 / FREEPASS");
}

main().finally(() => db.$disconnect());
