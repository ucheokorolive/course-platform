# Course Platform

A self-hosted course platform for a single creator. It covers courses, drip content, quizzes, lesson
discussions, and payments through **Paystack** and **Flutterwave**, including one-time
purchases, subscriptions, free trials, coupons and bundles. Video is streamed from **Cloudflare R2**, which doesn't charge for bandwidth.

Stack: Next.js 16 (App Router, Server Actions), TypeScript, PostgreSQL + Prisma, Tailwind CSS, hls.js.

## Features

**For students**
- Course catalog and sales pages with the curriculum and free preview lessons
- Lesson player: adaptive HLS video, Markdown content and downloadable resources
- **Drip content:** lessons unlock N days after enrollment, or on a fixed date
- **Sequential locking:** a lesson unlocks only once earlier lessons are completed (per course setting)
- **Quizzes:** single or multiple choice with a pass mark; passing is required to complete the lesson
- Progress tracking, plus "continue where you left off"
- **Discussions** under every lesson, with replies and an instructor badge
- Account page: manage subscriptions (cancel/resume) and view payment history

**For you (admin)**
- Courses → sections → lessons, with reordering, a Markdown editor, attachments and a quiz builder
- **Products:** a product unlocks one course or a bundle, for a one-time price or a monthly/quarterly/yearly subscription, with optional free-trial days
- **Coupons:** percent or fixed amount, usage limits, expiry, limited to certain products, and for subscriptions applied to the first N payments or forever
- Students list with search, plus manual "give free access"
- Sales and subscriptions overview

## Quick start (local)

Requires Node 20+, PostgreSQL and [ffmpeg](https://ffmpeg.org/download.html) (for video uploads).

```bash
npm install
cp .env.example .env          # then set DATABASE_URL
npm run db:migrate            # create tables
npm run db:seed               # optional: demo courses, products and coupons LAUNCH20 / FREEPASS
npm run dev                   # http://localhost:3000
```

**The first account you sign up with becomes the admin.** Without payment keys, checkout offers a
**"Test payment (dev only)"** option. It lets you simulate successful and failed payments end to end.
Without R2 keys, files are stored in `./.storage`.

## Uploading videos

Videos are encoded on **your** computer, so there's no encoding bill, and then uploaded to R2:

```bash
npm run video:upload -- ~/Videos/lesson-1.mp4 --lesson <lessonId>
```

The lesson ID appears in the lesson editor's URL, and the editor shows this command with the ID filled in.
The script creates 1080p/720p/480p/360p streams (only up to the source resolution) and uploads them.
It then attaches the video to the lesson. Without `--lesson`, it prints a key that you paste into the editor.
Use `--max-height 720` to save storage.

**How video is protected:** the app checks that the student has access, then gives the player a
playlist in which every segment is a **signed R2 link that expires after 6 hours**. Copying a link
from DevTools gets someone a few hours at most. The video bytes go straight from R2 to the student,
so your server's bandwidth stays near zero. No web platform can stop screen recording.

## Payments

### How it works
- **One-time purchases** use the provider's hosted checkout. After payment, the app *verifies the
  transaction with the provider's API* before granting access. It never trusts the redirect alone.
  The redirect and the webhook can both arrive. Fulfilment is idempotent, so only one of them takes effect.
- **Subscriptions are billed by this app**, not by Paystack/Flutterwave plans. The first payment
  saves the card (Paystack `authorization_code` / Flutterwave card token). After that,
  `/api/cron/billing` charges renewals when they're due. This means trials, coupons and retries
  work the same way on both providers.
- **Free trials:** a small verification charge (default ₦100) saves the card and is refunded
  immediately. The first real charge happens when the trial ends.
- **Failed renewals:** the subscription becomes *past due* and the student keeps access while
  the app retries after 1, 3 and 5 days. After the 4th failure, the subscription ends.
- **Cancel:** access continues until the end of the paid period. Students can resume before then.

### Setup
1. Add your secret keys to `.env`: `PAYSTACK_SECRET_KEY` and/or `FLUTTERWAVE_SECRET_KEY`. Use test keys first.
2. Set the webhook URLs in each dashboard:
   - Paystack: `https://YOUR-SITE/api/webhooks/paystack` (verified with HMAC-SHA512)
   - Flutterwave: `https://YOUR-SITE/api/webhooks/flutterwave`, and set a **secret hash** that matches `FLUTTERWAVE_WEBHOOK_HASH`
3. Make sure `/api/cron/billing` runs **hourly**, with the header `Authorization: Bearer $CRON_SECRET`:
   - Vercel: `vercel.json` already sets this up, and Vercel sends `CRON_SECRET` automatically. Hourly crons need the Pro plan; Hobby runs once a day, which still works but renewals happen up to a day late.
   - Elsewhere: use any cron service, e.g. `curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://YOUR-SITE/api/cron/billing`

Amounts are stored in minor units (kobo), and Flutterwave conversions are handled for you.

## Cloudflare R2 setup

1. Cloudflare dashboard → **R2** → create a bucket, e.g. `courses`. Keep it **private** (no public access).
2. R2 → **Manage API tokens** → create a token with *Object Read & Write* on that bucket.
   Copy the Access Key ID, Secret Access Key and your Account ID into `.env`.
3. Bucket → **Settings → CORS policy**. This lets browsers fetch video segments:
   ```json
   [
     {
       "AllowedOrigins": ["https://YOUR-SITE", "http://localhost:3000"],
       "AllowedMethods": ["GET", "HEAD"],
       "AllowedHeaders": ["*"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

Already uploaded files while testing locally? Run `npm run storage:push` once to copy the `.storage/` folder into R2.

**Cost:** storage is $0.015/GB-month (the first 10 GB are free), and **bandwidth is free**. 20 hours of course
video in three qualities takes about 60 GB, which is roughly $1/month no matter how many students watch.

## Deploying

Any Node host works: Vercel, Railway, Render, Fly.io or a VPS. You also need a PostgreSQL database
(Neon, Supabase, Railway…).

```bash
npm run build
npm run db:deploy   # apply migrations in production
npm start
```

Checklist:
- [ ] Set every variable from `.env.example`, especially `APP_URL`, `CRON_SECRET` and `SIGNING_SECRET`
- [ ] Use **live** payment keys and register both webhook URLs
- [ ] Add your domain to the R2 CORS policy
- [ ] Check that the billing cron runs (visit the provider dashboards after a trial ends)
- [ ] Do **not** set `ENABLE_MOCK_PAYMENTS` on the live site

**Attachment uploads** go through the server and are capped at 50 MB. On Vercel, request bodies
are limited to ~4.5 MB, so keep attachments small there, or host on Railway/Render/a VPS.

## Project structure

```
prisma/schema.prisma        data model (courses, lessons, quizzes, products, coupons, orders, subscriptions)
prisma/seed.ts              demo content
scripts/video-upload.ts     ffmpeg → HLS → R2
src/lib/access.ts           who can open which lesson (enrollment, drip, sequential lock)
src/lib/billing.ts          checkout, fulfilment, renewals, cancellation
src/lib/payments/           Paystack, Flutterwave, mock providers
src/lib/storage-core.ts     R2 (or local disk) + signed URLs
src/app/learn/…             lesson player, quiz, discussion
src/app/checkout/…          checkout, provider callback, result page
src/app/admin/…             admin dashboard
src/app/api/video/…         access-checked HLS playlists with signed segment URLs
src/app/api/webhooks/…      payment webhooks
src/app/api/cron/billing    subscription renewals
```
