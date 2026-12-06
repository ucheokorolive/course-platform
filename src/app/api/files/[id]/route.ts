import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getLessonAccess } from "@/lib/access";
import { signedUrl } from "@/lib/storage";

/** Lesson attachment download: checks access, then redirects to a 5-minute signed link. */
export async function GET(_req: Request, ctx: RouteContext<"/api/files/[id]">) {
  const { id } = await ctx.params;
  const attachment = await db.attachment.findUnique({ where: { id } });
  if (!attachment) return new Response("Not found", { status: 404 });
  const access = await getLessonAccess(attachment.lessonId, await getCurrentUser());
  if (!access?.allowed) return new Response("Forbidden", { status: 403 });
  return Response.redirect(await signedUrl(attachment.key, 300, attachment.fileName), 302);
}
