import { useState } from "react";
import { Link } from "react-router-dom";
import { Header } from "../components/Header.tsx";
import { ScorePanel } from "../components/ScorePanel.tsx";
import { loadScores, type Scorebook } from "../lib/scores.ts";
import { weeks } from "../weeks/registry.ts";

const steps = [
  ["01", "Read", "One example, with the numbers written out. No coding."],
  ["02", "Trade", "Six books, 30 seconds each. Click the trade, then the next book arrives."],
  ["03", "Code", "Optional. The long tape runs in code. Change one number and grade a fresh day."],
];

export function Home() {
  const [scores, setScores] = useState<Scorebook>(() => loadScores());

  return (
    <div className="min-h-screen bg-floor">
      <Header />
      <main className="mx-auto max-w-5xl px-5 py-10">
        <p className="max-w-2xl font-display text-4xl leading-tight tracking-tight">
          A trading desk for one idea a week.
        </p>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-muted">
          Built for a finance society, not a quant interview. Each week you can trade by hand. The code is there when
          you want it.
        </p>
        <ol className="mt-10 grid gap-3 md:grid-cols-3">
          {steps.map(([n, title, body]) => (
            <li key={n} className="border border-line bg-panel p-4">
              <div className="font-mono text-xs text-gold">{n}</div>
              <h2 className="mt-2 font-display text-2xl">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
            </li>
          ))}
        </ol>
        <div className="mt-10 grid gap-3 md:grid-cols-2">
          {weeks.map((week) => {
            const body = (
              <>
                <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.14em] text-muted">
                  <span>{week.duration}</span>
                  <span>{week.status === "open" ? "Open" : "Later"}</span>
                </div>
                <h2 className="mt-3 font-display text-3xl">{week.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted">{week.teaser}</p>
              </>
            );
            if (week.status === "locked") {
              return (
                <div key={week.id} className="border border-line p-5 opacity-60">
                  {body}
                </div>
              );
            }
            return (
              <Link key={week.id} to={`/week/${week.id}`} className="border border-line p-5 transition-colors hover:border-gold">
                {body}
              </Link>
            );
          })}
        </div>
        <ScorePanel book={scores} onChange={setScores} />
      </main>
    </div>
  );
}
