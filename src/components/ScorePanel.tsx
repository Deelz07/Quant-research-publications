import { useState } from "react";
import { formatPnl } from "../lib/format.ts";
import { scoreSummary, setNickname, type Scorebook, type ScoreField } from "../lib/scores.ts";
import { buttonClass } from "../lib/styles.ts";
import { weeks } from "../weeks/registry.ts";

const labels: Record<ScoreField, string> = {
  manualTrain: "Manual train",
  manualTest: "Manual test",
  algoTrain: "Code train",
  algoTest: "Code test",
};

export function ScorePanel({
  book,
  onChange,
  compact = false,
}: {
  book: Scorebook;
  onChange: (book: Scorebook) => void;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const summary = scoreSummary(weeks, book);
  const hasScore = summary.split("\n").length > 1;

  async function copy() {
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className={compact ? "" : "mt-12 border border-line bg-panel p-5"}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl">{compact ? "Your scores" : "Scores stay on this laptop"}</h2>
          {!compact && (
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
              There is no shared leaderboard. Copy the summary into the society sheet when the session ends.
            </p>
          )}
        </div>
        <button type="button" className={buttonClass} onClick={() => void copy()}>
          {copied ? "Copied" : "Copy summary"}
        </button>
      </div>
      <label className="mt-4 block text-xs uppercase tracking-[0.14em] text-muted">
        Name on the sheet
        <input
          value={book.nickname}
          onChange={(event) => onChange(setNickname(event.target.value))}
          className="mt-1 block w-full max-w-xs border border-line bg-floor px-3 py-2 text-sm tracking-normal text-ink outline-none focus:border-gold"
          placeholder="Your name"
          autoComplete="nickname"
        />
      </label>
      {hasScore ? (
        <ul className="mt-4 space-y-1 font-mono text-sm">
          {weeks.map((week) => {
            const scores = book.weeks[week.id];
            if (!scores) return null;
            return (Object.keys(labels) as ScoreField[]).map((field) => {
              const pnl = scores[field];
              if (pnl === undefined) return null;
              return (
                <li key={`${week.id}-${field}`} className="flex justify-between gap-4">
                  <span className="text-muted">
                    {week.title} · {labels[field]}
                  </span>
                  <span className={pnl > 0 ? "text-bid" : pnl < 0 ? "text-ask" : "text-ink"}>{formatPnl(pnl)}</span>
                </li>
              );
            });
          })}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted">No scores yet. A score is your profit when the session ends.</p>
      )}
    </section>
  );
}
