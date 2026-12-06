import { getCurrentUser } from "@/lib/auth";
import { getLessonAccess } from "@/lib/access";
import { getObjectText, signedUrl } from "@/lib/storage";

const SEGMENT_TTL = 6 * 3600; // signed segment links live long enough for one viewing session

/**
 * Serves a lesson's HLS playlists after checking access. Playlists are rewritten so every
 * media segment points at a short-lived signed R2 URL; the video bytes themselves are
 * downloaded straight from R2 (free egress) and never pass through this server.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/video/[lessonId]/[...path]">) {
  const { lessonId, path } = await ctx.params;
  const rel = path.join("/");
  if (!/^[\w\-./]+\.m3u8$/.test(rel) || rel.includes("..")) return new Response("Not found", { status: 404 });

  const user = await getCurrentUser();
  const access = await getLessonAccess(lessonId, user);
  if (!access?.allowed || !access.lesson.videoKey) return new Response("Forbidden", { status: 403 });

  const prefix = access.lesson.videoKey.replace(/\/$/, "");
  const playlist = await getObjectText(`${prefix}/${rel}`);
  if (playlist == null) return new Response("Not found", { status: 404 });

  const dir = rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/") + 1) : "";
  const sign = (uri: string) => signedUrl(`${prefix}/${dir}${uri}`, SEGMENT_TTL);

  const lines = await Promise.all(
    playlist.split("\n").map(async (line) => {
      const t = line.trim();
      if (!t) return line;
      if (t.startsWith("#")) {
        // fMP4 init segments: #EXT-X-MAP:URI="init.mp4"
        const m = t.match(/URI="([^"]+)"/);
        if (m && t.startsWith("#EXT-X-MAP")) return t.replace(m[1], await sign(m[1]));
        return line;
      }
      if (/^https?:\/\//.test(t)) return line;
      if (t.endsWith(".m3u8")) return t; // variant playlist: relative, comes back through this route
      return sign(t); // media segment
    }),
  );

  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "application/vnd.apple.mpegurl", "Cache-Control": "private, no-store" },
  });
}
