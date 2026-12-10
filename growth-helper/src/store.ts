import { mkdirSync, readFileSync, writeFileSync, appendFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

export const DATA_DIR = "data";

function ensure(dir: string) {
  mkdirSync(dir, { recursive: true });
}

export function readJson<T>(file: string, fallback: T): T {
  const p = join(DATA_DIR, file);
  return existsSync(p) ? (JSON.parse(readFileSync(p, "utf8")) as T) : fallback;
}

export function writeJson(file: string, value: unknown) {
  const p = join(DATA_DIR, file);
  ensure(join(p, ".."));
  writeFileSync(p, JSON.stringify(value, null, 2));
}

export function appendJsonl(file: string, value: unknown) {
  ensure(DATA_DIR);
  appendFileSync(join(DATA_DIR, file), JSON.stringify(value) + "\n");
}

export function readJsonl<T>(file: string): T[] {
  const p = join(DATA_DIR, file);
  if (!existsSync(p)) return [];
  return readFileSync(p, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as T);
}

export function latestScanFile(): string | null {
  const dir = join(DATA_DIR, "scans");
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  return files.length ? join("scans", files[files.length - 1]) : null;
}

/** One pick / adjust / skip decision, with the user's reason. This is what the bot learns from. */
export interface Decision {
  at: string;
  scan: string;
  suggestionId: string;
  format: string;
  idea: string;
  action: "pick" | "adjust" | "skip";
  reason: string;
  adjustment?: string;
}
