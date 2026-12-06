import { env } from "@/lib/env";
import { runBilling } from "@/lib/billing";

/**
 * Charges due subscriptions, retries failed ones and expires cancelled ones.
 * Call it every hour, e.g. Vercel Cron, or: curl -H "Authorization: Bearer $CRON_SECRET" https://yoursite/api/cron/billing
 */
export async function GET(req: Request) {
  const devOpen = process.env.NODE_ENV !== "production" && !env.cronSecret;
  const authorized = Boolean(env.cronSecret) && req.headers.get("authorization") === `Bearer ${env.cronSecret}`;
  if (!devOpen && !authorized) {
    return new Response("Unauthorized", { status: 401 });
  }
  return Response.json(await runBilling());
}
