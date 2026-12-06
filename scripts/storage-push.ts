/**
 * Copy everything in the local .storage/ folder (files uploaded before R2 was set up) to R2,
 * keeping the same keys so existing lessons keep working.
 *
 *   npm run storage:push
 */
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import { putObject } from "../src/lib/storage-core";
import { r2Configured } from "../src/lib/env";

const TYPES: Record<string, string> = {
  m3u8: "application/vnd.apple.mpegurl", ts: "video/mp2t", mp4: "video/mp4", pdf: "application/pdf",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", zip: "application/zip",
  doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

async function main() {
  if (!r2Configured()) {
    console.error("\n✗ R2 isn't configured. Fill in R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET in .env first.\n");
    process.exit(1);
  }
  const root = path.join(process.cwd(), ".storage");
  if (!existsSync(root)) {
    console.log("Nothing to copy: there is no .storage folder.");
    return;
  }
  const files: string[] = [];
  const walk = (d: string) =>
    readdirSync(d).forEach((f) => {
      const p = path.join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else files.push(p);
    });
  walk(root);
  console.log(`Copying ${files.length} files to R2…`);

  let done = 0;
  const queue = [...files];
  const worker = async () => {
    for (let f = queue.shift(); f; f = queue.shift()) {
      const key = path.relative(root, f).split(path.sep).join("/");
      const ext = key.split(".").pop()?.toLowerCase() ?? "";
      for (let attempt = 1; ; attempt++) {
        try {
          await putObject(key, readFileSync(f), TYPES[ext] ?? "application/octet-stream");
          break;
        } catch (e) {
          if (attempt >= 4) throw e;
          await new Promise((r) => setTimeout(r, 1000 * attempt));
        }
      }
      process.stdout.write(`\r  ${++done}/${files.length}`);
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  console.log("\n✓ Done. Your existing videos and files are now in R2.");
  console.log("  Once you've checked they play, you can delete the .storage folder to free up space.\n");
}

main().catch((e) => {
  console.error("\n✗", e.message ?? e);
  process.exit(1);
});
