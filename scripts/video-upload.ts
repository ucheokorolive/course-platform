/**
 * Encode a video for adaptive streaming (HLS) and upload it to R2.
 *
 *   npm run video:upload -- path/to/video.mp4                # prints the video key
 *   npm run video:upload -- path/to/video.mp4 --lesson <id>  # also attaches it to a lesson
 *
 * Needs ffmpeg installed (https://ffmpeg.org/download.html). Encoding happens on your
 * computer, so there is no encoding bill. Without R2_* env vars it writes to .storage/ (dev).
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { putObject } from "../src/lib/storage-core";
import { r2Configured } from "../src/lib/env";

const RENDITIONS = [
  { height: 1080, videoKbps: 5000, audioKbps: 128 },
  { height: 720, videoKbps: 2800, audioKbps: 128 },
  { height: 480, videoKbps: 1200, audioKbps: 96 },
  { height: 360, videoKbps: 700, audioKbps: 64 },
];

function usage(msg?: string): never {
  if (msg) console.error(`\n✗ ${msg}\n`);
  console.error("Usage: npm run video:upload -- <video-file> [--lesson <lessonId>] [--max-height 720]");
  process.exit(1);
}

function probe(file: string) {
  const out = execFileSync("ffprobe", [
    "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", file,
  ]).toString();
  const j = JSON.parse(out);
  return {
    width: Number(j.streams?.[0]?.width),
    height: Number(j.streams?.[0]?.height),
    duration: Math.round(Number(j.format?.duration ?? 0)),
  };
}

function hasAudio(file: string) {
  const out = execFileSync("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", file]).toString();
  return out.trim().length > 0;
}

async function uploadDir(localDir: string, prefix: string) {
  const files: string[] = [];
  const walk = (d: string) =>
    readdirSync(d).forEach((f) => {
      const p = path.join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else files.push(p);
    });
  walk(localDir);

  let done = 0;
  const queue = [...files];
  const worker = async () => {
    for (let f = queue.shift(); f; f = queue.shift()) {
      const rel = path.relative(localDir, f).split(path.sep).join("/");
      const type = rel.endsWith(".m3u8") ? "application/vnd.apple.mpegurl" : "video/mp2t";
      for (let attempt = 1; ; attempt++) {
        try {
          await putObject(`${prefix}/${rel}`, readFileSync(f), type);
          break;
        } catch (e) {
          if (attempt >= 4) throw e;
          await new Promise((r) => setTimeout(r, 1000 * attempt));
        }
      }
      process.stdout.write(`\r  Uploading… ${++done}/${files.length}`);
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  process.stdout.write("\n");
}

async function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--lesson" && args[args.indexOf(a) - 1] !== "--max-height");
  const lessonId = args.includes("--lesson") ? args[args.indexOf("--lesson") + 1] : undefined;
  const maxHeight = args.includes("--max-height") ? Number(args[args.indexOf("--max-height") + 1]) : 1080;
  if (!file) usage();
  if (spawnSync("ffmpeg", ["-version"]).status !== 0) usage("ffmpeg is not installed or not on your PATH");

  const db = new PrismaClient();
  if (lessonId && !(await db.lesson.findUnique({ where: { id: lessonId } }))) usage(`No lesson with id ${lessonId}`);

  const src = probe(file);
  if (!src.height) usage("Couldn't read the video's dimensions");
  const audio = hasAudio(file);
  let renditions = RENDITIONS.filter((r) => r.height <= Math.min(src.height, maxHeight));
  if (renditions.length === 0) renditions = [RENDITIONS[RENDITIONS.length - 1]];

  console.log(`\n▶ ${path.basename(file)}: ${src.width}x${src.height}, ${Math.round(src.duration / 60)} min`);
  console.log(`  Storage: ${r2Configured() ? "Cloudflare R2" : "local .storage/ (R2 not configured)"}`);

  const work = mkdtempSync(path.join(tmpdir(), "hls-"));
  const master = ["#EXTM3U", "#EXT-X-VERSION:3"];
  try {
    for (const r of renditions) {
      const width = Math.round((src.width * r.height) / src.height / 2) * 2;
      const dir = path.join(work, `${r.height}p`);
      mkdirSync(dir, { recursive: true });
      console.log(`  Encoding ${r.height}p…`);
      const res = spawnSync("ffmpeg", [
        "-y", "-hide_banner", "-loglevel", "error", "-stats", "-i", file,
        "-vf", `scale=${width}:${r.height}`, "-pix_fmt", "yuv420p",
        "-c:v", "libx264", "-preset", "veryfast", "-profile:v", "main", "-crf", "21",
        "-maxrate", `${r.videoKbps}k`, "-bufsize", `${r.videoKbps * 2}k`,
        "-g", "48", "-keyint_min", "48", "-sc_threshold", "0",
        ...(audio ? ["-c:a", "aac", "-b:a", `${r.audioKbps}k`, "-ac", "2"] : ["-an"]),
        "-hls_time", "6", "-hls_playlist_type", "vod",
        "-hls_segment_filename", path.join(dir, "seg_%04d.ts"),
        path.join(dir, "index.m3u8"),
      ], { stdio: ["ignore", "inherit", "inherit"] });
      if (res.status !== 0) throw new Error(`ffmpeg failed for ${r.height}p`);
      const bandwidth = (r.videoKbps + (audio ? r.audioKbps : 0)) * 1000;
      master.push(`#EXT-X-STREAM-INF:BANDWIDTH=${bandwidth},RESOLUTION=${width}x${r.height}`, `${r.height}p/index.m3u8`);
    }
    writeFileSync(path.join(work, "index.m3u8"), master.join("\n") + "\n");

    const base = path.basename(file, path.extname(file)).toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);
    const key = `videos/${base}-${randomBytes(4).toString("hex")}`;
    await uploadDir(work, key);

    if (lessonId) {
      await db.lesson.update({ where: { id: lessonId }, data: { videoKey: key, durationSec: src.duration } });
      console.log(`\n✓ Attached to lesson ${lessonId}`);
    }
    console.log(`\n✓ Video key: ${key}`);
    console.log(`  Duration: ${src.duration}s. Paste the key into the lesson editor if you didn't use --lesson.\n`);
  } finally {
    rmSync(work, { recursive: true, force: true });
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error("\n✗", e.message ?? e);
  process.exit(1);
});
