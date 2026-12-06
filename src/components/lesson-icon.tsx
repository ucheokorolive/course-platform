import type { LessonState } from "@/lib/access";

export function LessonIcon({ state }: { state: LessonState }) {
  const map: Record<LessonState, [string, string]> = {
    completed: ["✓", "bg-green-100 text-green-700"],
    available: ["▶", "bg-brand-50 text-brand-600"],
    drip: ["⏱", "bg-amber-50 text-amber-700"],
    sequence: ["🔒", "bg-slate-100 text-slate-500"],
    paywall: ["🔒", "bg-slate-100 text-slate-500"],
  };
  const [icon, cls] = map[state];
  return <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${cls}`}>{icon}</span>;
}

export function stateHint(state: LessonState, availableAt: Date | null) {
  if (state === "drip" && availableAt)
    return `Unlocks ${availableAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`;
  if (state === "sequence") return "Complete previous lessons first";
  if (state === "paywall") return "Enroll to unlock";
  return null;
}

export function formatDuration(sec: number | null) {
  if (!sec) return null;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
