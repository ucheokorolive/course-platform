import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { loadConfig, type Config } from "./config.ts";
import { analyseFormats, suggestNext, type FormatReport } from "./claude.ts";
import { usualViews, multiple, tier } from "./outliers.ts";
import { appendJsonl, latestScanFile, readJson, readJsonl, writeJson, type Decision } from "./store.ts";
import { searchRecent, userByHandle, userPosts, type XPost, type XUser } from "./x.ts";

type Outlier = XPost & { multiple: number; usual: number; author: string };
interface Scan {
  at: string;
  outliers: Outlier[];
  report: FormatReport;
  status: Record<string, "pending" | Decision["action"]>;
}
interface Baseline { usual: number | null; history: { id: string; impressions: number }[]; at: string }

const WEEK = 7 * 24 * 3600 * 1000;
const fmt = (n: number) => Intl.NumberFormat("en", { notation: "compact" }).format(n);

/** Creator baselines are cached for a week so repeat scans don't re-pay for the same X calls. */
async function baselineFor(user: XUser, cache: Record<string, Baseline>): Promise<Baseline> {
  const hit = cache[user.id];
  if (hit && Date.now() - Date.parse(hit.at) < WEEK) return hit;
  const posts = await userPosts(user, 100);
  const b: Baseline = {
    history: posts.map((p) => ({ id: p.id, impressions: p.impressions })),
    usual: null,
    at: new Date().toISOString(),
  };
  cache[user.id] = b;
  return b;
}

async function scan(cfg: Config) {
  console.log(`Searching X for posts from the last 7 days in: ${cfg.niche}`);
  const pool = new Map<string, XPost>();
  const users = new Map<string, XUser>();
  for (const q of cfg.searchQueries) {
    const r = await searchRecent(q);
    r.posts.forEach((p) => pool.set(p.id, p));
    r.users.forEach((u, id) => users.set(id, u));
    console.log(`  "${q}": ${r.posts.length} posts`);
  }

  // Best post per author, ranked by views per follower, to choose whose baseline is worth fetching.
  const best = new Map<string, XPost>();
  for (const p of pool.values()) {
    const u = users.get(p.authorId);
    if (!u || u.followers < cfg.minAuthorFollowers) continue;
    if (!best.has(p.authorId) || best.get(p.authorId)!.impressions < p.impressions) best.set(p.authorId, p);
  }
  const shortlist = [...best.values()]
    .sort((a, b) => b.impressions / users.get(b.authorId)!.followers - a.impressions / users.get(a.authorId)!.followers)
    .slice(0, cfg.maxAuthorsToBaseline);
  console.log(`Checking ${shortlist.length} creators' usual views...`);

  const cache = readJson<Record<string, Baseline>>("baselines.json", {});
  const outliers: Outlier[] = [];
  for (const top of shortlist) {
    const u = users.get(top.authorId)!;
    let b: Baseline;
    try {
      b = await baselineFor(u, cache);
    } catch (e) {
      console.warn(`  skipped @${u.username}: ${(e as Error).message}`);
      continue;
    }
    // Judge every post this creator has in the pool, not just their top one.
    for (const p of [...pool.values()].filter((x) => x.authorId === u.id)) {
      const usual = usualViews(b.history, p.id);
      if (!usual) continue;
      const m = multiple(p.impressions, usual);
      if (m >= cfg.minMultiple) outliers.push({ ...p, usual, multiple: m, author: u.username });
    }
  }
  writeJson("baselines.json", cache);
  outliers.sort((a, b) => b.multiple - a.multiple);

  if (!outliers.length) {
    console.log(`\nNo posts hit ${cfg.minMultiple}x their creator's usual views this week. Try broader searchQueries, or check again in a few days.`);
    return;
  }
  console.log(`\n${outliers.length} posts at ${cfg.minMultiple}x+ their creator's usual views:`);
  for (const o of outliers.slice(0, 15)) {
    console.log(`  ${tier(o.multiple).padEnd(7)} ${o.multiple.toFixed(0).padStart(3)}x  ${fmt(o.impressions).padStart(6)} views (usual ${fmt(o.usual)})  @${o.author}  ${o.url}`);
  }

  console.log("\nAsking Claude which formats are behind these, and how the best 2 fit your ideas...");
  const report = await analyseFormats(cfg, readJsonl<Decision>("decisions.jsonl"), outliers.slice(0, 40));
  const at = new Date().toISOString();
  const file = `scans/${at.replace(/[:.]/g, "-")}.json`;
  writeJson(file, {
    at,
    outliers,
    report,
    status: Object.fromEntries(report.suggestions.map((s) => [s.id, "pending"])),
  } satisfies Scan);

  printReport(report, outliers);
  console.log(`\nSaved to data/${file}. Next: npm run review  (pick, adjust or skip each suggestion, and say why)`);
}

function printReport(report: FormatReport, outliers: Outlier[]) {
  const byId = new Map(outliers.map((o) => [o.id, o]));
  console.log("\n=== Formats taking off this week ===");
  for (const f of report.formats) {
    console.log(`\n■ ${f.name}  (best: ${f.bestMultiple.toFixed(0)}x)`);
    f.anatomy.forEach((a, i) => console.log(`   ${i + 1}. ${a}`));
    console.log(`   Why it's working: ${f.whyItsWorking}`);
    f.examplePostIds.slice(0, 3).forEach((id) => byId.get(id) && console.log(`   e.g. ${byId.get(id)!.url}`));
  }
  console.log("\n=== Top 2 for you ===");
  for (const s of report.suggestions) printSuggestion(s);
}

function printSuggestion(s: FormatReport["suggestions"][number]) {
  console.log(`\n[${s.id}] ${s.format}  →  ${s.idea}`);
  console.log(`   How it fits:  ${s.howItFits}`);
  console.log(`   Your voice:   ${s.voiceNotes}`);
  console.log(`   Watch out:    ${s.watchOut}`);
  console.log(`   From your past choices: ${s.preferenceNote}`);
}

async function review() {
  const file = latestScanFile();
  if (!file) return console.log("No scan yet. Run: npm run scan");
  const scan = readJson<Scan>(file, null as unknown as Scan);
  const pending = scan.report.suggestions.filter((s) => scan.status[s.id] === "pending");
  if (!pending.length) return console.log(`Every suggestion in the latest scan (${scan.at}) has been reviewed. Run: npm run scan`);

  const rl = createInterface({ input: stdin, output: stdout });
  const askUntil = async (q: string, ok: (a: string) => boolean) => {
    for (;;) {
      const a = (await rl.question(q)).trim();
      if (ok(a)) return a;
    }
  };
  try {
    for (const s of pending) {
      printSuggestion(s);
      const a = (await askUntil("\n   [p]ick, [a]djust or [s]kip? ", (x) => /^[pas]/i.test(x)))[0].toLowerCase();
      const action = ({ p: "pick", a: "adjust", s: "skip" } as const)[a as "p" | "a" | "s"];
      const adjustment = action === "adjust" ? await askUntil("   What would you change? ", (x) => x.length > 0) : undefined;
      const reason = await askUntil(
        `   Why ${action === "skip" ? "skip it" : action === "pick" ? "this one" : "that change"}? (it learns from this) `,
        (x) => x.length >= 3,
      );
      appendJsonl("decisions.jsonl", {
        at: new Date().toISOString(), scan: file, suggestionId: s.id,
        format: s.format, idea: s.idea, action, reason, adjustment,
      } satisfies Decision);
      scan.status[s.id] = action;
      writeJson(file, scan);
      if (action !== "skip") console.log("   Saved. Now write the post yourself, in your words. That's the part that matters.");
    }
  } finally {
    rl.close();
  }
}

async function next(cfg: Config, postArg?: string) {
  const me = await userByHandle(cfg.handle);
  const mine = await userPosts(me, 100);
  const history = mine.map((p) => ({ id: p.id, impressions: p.impressions }));

  let win: (XPost & { multiple: number; usual: number }) | undefined;
  if (postArg) {
    const id = postArg.match(/(\d{5,})\/?$/)?.[1] ?? postArg;
    const p = mine.find((x) => x.id === id);
    if (!p) throw new Error(`Post ${id} isn't among @${me.username}'s last 100 original posts.`);
    const usual = usualViews(history, p.id);
    if (!usual) throw new Error("Not enough post history to work out your usual views yet (need 5+ other posts).");
    win = { ...p, usual, multiple: multiple(p.impressions, usual) };
  } else {
    const seen = new Set(readJsonl<{ postId: string }>("wins.jsonl").map((w) => w.postId));
    win = mine
      .filter((p) => Date.now() - Date.parse(p.createdAt) < 2 * WEEK && !seen.has(p.id))
      .map((p) => {
        const usual = usualViews(history, p.id);
        return usual ? { ...p, usual, multiple: multiple(p.impressions, usual) } : null;
      })
      .filter((p): p is NonNullable<typeof p> => !!p && p.multiple >= cfg.wellPerformingMultiple)
      .sort((a, b) => b.multiple - a.multiple)[0];
    if (!win) {
      return console.log(`None of your posts from the last 2 weeks hit ${cfg.wellPerformingMultiple}x your usual views yet. To use a specific post anyway: npm run next -- <post url>`);
    }
  }

  console.log(`Your post at ${win.multiple.toFixed(1)}x usual (${fmt(win.impressions)} vs ~${fmt(win.usual)}): ${win.url}`);
  console.log("Asking Claude what worked and what to post next...");
  const decisions = readJsonl<Decision>("decisions.jsonl");
  const picked = [...new Set(decisions.filter((d) => d.action !== "skip").slice(-10).map((d) => d.format))];
  const r = await suggestNext(cfg, decisions, win, mine, picked);
  appendJsonl("wins.jsonl", { at: new Date().toISOString(), postId: win.id, multiple: win.multiple, ...r });

  console.log(`\nWhat worked: ${r.whatWorked}\n\n=== Your next 3 posts ===`);
  r.nextPosts.forEach((n, i) => {
    console.log(`\n${i + 1}. ${n.idea}\n   Format: ${n.format}\n   Why next: ${n.whyNext}`);
    n.structure.forEach((b) => console.log(`   - ${b}`));
  });
  console.log("\nThese are directions, not drafts. Write them yourself.");
}

function prefs() {
  const d = readJsonl<Decision>("decisions.jsonl");
  if (!d.length) return console.log("No decisions yet. Run: npm run scan, then npm run review");
  const count = (a: Decision["action"]) => d.filter((x) => x.action === a).length;
  console.log(`${d.length} decisions: ${count("pick")} picked, ${count("adjust")} adjusted, ${count("skip")} skipped\n`);
  for (const x of d.slice(-20)) {
    console.log(`${x.at.slice(0, 10)}  ${x.action.padEnd(6)} ${x.format} → ${x.idea}\n            why: ${x.reason}${x.adjustment ? `\n            change: ${x.adjustment}` : ""}`);
  }
}

const [cmd, arg] = process.argv.slice(2);
try {
  if (cmd === "scan") await scan(loadConfig());
  else if (cmd === "review") await review();
  else if (cmd === "next") await next(loadConfig(), arg);
  else if (cmd === "prefs") prefs();
  else console.log("Usage: npm run scan | review | next [-- <post url>] | prefs");
} catch (e) {
  console.error(`\nGrowth Helper: ${(e as Error).message}`);
  process.exitCode = 1;
}
