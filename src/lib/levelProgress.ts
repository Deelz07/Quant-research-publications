const KEY = "floor-etf-levels-v1";

export interface LevelMarks {
  [id: string]: { train?: boolean; test?: boolean };
}

export function loadLevelMarks(): LevelMarks {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as LevelMarks;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function markLevel(id: string, which: "train" | "test"): LevelMarks {
  const marks = loadLevelMarks();
  const current = marks[id] ?? {};
  if (current[which]) return marks;
  const next = { ...marks, [id]: { ...current, [which]: true } };
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}
