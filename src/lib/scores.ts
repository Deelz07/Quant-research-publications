import type { WeekDefinition } from "../weeks/registry.ts";

const KEY = "floor-scores-v1";

export type ScoreField = "manualTrain" | "manualTest" | "algoTrain" | "algoTest";

export interface Scorebook {
  nickname: string;
  weeks: Record<string, Partial<Record<ScoreField, number>>>;
}

const EMPTY: Scorebook = { nickname: "", weeks: {} };

export function loadScores(): Scorebook {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY, weeks: {} };
    const parsed = JSON.parse(raw) as Scorebook;
    if (!parsed || typeof parsed !== "object") return { ...EMPTY, weeks: {} };
    return {
      nickname: typeof parsed.nickname === "string" ? parsed.nickname : "",
      weeks: parsed.weeks ?? {},
    };
  } catch {
    return { ...EMPTY, weeks: {} };
  }
}

export function saveScores(book: Scorebook): void {
  localStorage.setItem(KEY, JSON.stringify(book));
}

export function recordScore(weekId: string, field: ScoreField, pnlCents: number): Scorebook {
  const book = loadScores();
  const current = book.weeks[weekId] ?? {};
  const previous = current[field];
  if (previous !== undefined && pnlCents <= previous) return book;
  book.weeks[weekId] = { ...current, [field]: pnlCents };
  saveScores(book);
  return book;
}

export function setNickname(nickname: string): Scorebook {
  const book = loadScores();
  book.nickname = nickname;
  saveScores(book);
  return book;
}

const FIELD_LABEL: Record<ScoreField, string> = {
  manualTrain: "manual, train",
  manualTest: "manual, test",
  algoTrain: "code, train",
  algoTest: "code, test",
};

export function scoreSummary(weeks: readonly WeekDefinition[], book: Scorebook): string {
  const name = book.nickname.trim() || "Unnamed";
  const lines = [`Floor — ${name}`];
  for (const week of weeks) {
    const scores = book.weeks[week.id];
    if (!scores) continue;
    for (const field of Object.keys(FIELD_LABEL) as ScoreField[]) {
      const pnl = scores[field];
      if (pnl === undefined) continue;
      const sign = pnl > 0 ? "+" : pnl < 0 ? "-" : "";
      const abs = Math.abs(pnl);
      const text = `${Math.floor(abs / 100).toLocaleString("en-US")}.${(abs % 100).toString().padStart(2, "0")}`;
      lines.push(`${week.title}, ${FIELD_LABEL[field]}: ${sign}${text}`);
    }
  }
  if (lines.length === 1) lines.push("No scores yet.");
  return lines.join("\n");
}
