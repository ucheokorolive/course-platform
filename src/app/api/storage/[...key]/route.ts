import type { NextRequest } from "next/server";
import { r2Configured } from "@/lib/env";
import { readLocal, verifyLocalSignature } from "@/lib/storage";

const TYPES: Record<string, string> = {
  m3u8: "application/vnd.apple.mpegurl", ts: "video/mp2t", m4s: "video/iso.segment", mp4: "video/mp4",
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", zip: "application/zip",
};

/** Development stand-in for R2 presigned URLs (only active when R2 isn't configured). */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/storage/[...key]">) {
  if (r2Configured()) return new Response("Not found", { status: 404 });
  const key = (await ctx.params).key.map(decodeURIComponent).join("/");
  const sp = req.nextUrl.searchParams;
  if (!verifyLocalSignature(key, Number(sp.get("exp")), sp.get("sig") ?? "")) {
    return new Response("Link expired", { status: 403 });
  }
  try {
    const data = await readLocal(key);
    const ext = key.split(".").pop()?.toLowerCase() ?? "";
    const headers: Record<string, string> = {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      "Cache-Control": "private, max-age=3600",
    };
    const dl = sp.get("dl");
    if (dl) headers["Content-Disposition"] = `attachment; filename="${dl.replace(/"/g, "")}"`;
    return new Response(new Uint8Array(data), { headers });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
