import { buttonClass, buttonOnClass } from "../lib/styles.ts";
import type { DatasetName } from "../sim/protocol.ts";

export function AlgoPanel({
  code,
  running,
  ready,
  progress,
  error,
  log,
  trainUrl,
  testUrl,
  onCode,
  onRun,
  onStop,
  onReset,
}: {
  code: string;
  running: boolean;
  ready: boolean;
  progress: { tick: number; total: number } | null;
  error: string | null;
  log: string;
  trainUrl: string;
  testUrl: string;
  onCode: (code: string) => void;
  onRun: (which: DatasetName) => void;
  onStop: () => void;
  onReset: () => void;
}) {
  const ratio = progress && progress.total > 0 ? Math.min(1, progress.tick / progress.total) : 0;
  return (
    <section className="border border-line bg-panel p-3">
      <h2 className="font-display text-2xl">Code</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        You can finish the week without this. The template already trades. Change{" "}
        <span className="font-mono text-ink">EDGE</span>, run the training day, then grade the test day.
      </p>
      <textarea
        value={code}
        onChange={(event) => onCode(event.target.value)}
        spellCheck={false}
        aria-label="Strategy"
        className="mt-3 h-[420px] w-full resize-y border border-line bg-floor p-3 font-mono text-[12px] leading-relaxed text-ink outline-none focus:border-gold"
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={buttonClass} disabled={!ready || running} onClick={() => onRun("train")}>
          Run train
        </button>
        <button type="button" className={buttonOnClass} disabled={!ready || running} onClick={() => onRun("test")}>
          Grade test
        </button>
        {running && (
          <button type="button" className={buttonClass} onClick={onStop}>
            Stop
          </button>
        )}
        <button type="button" className={buttonClass} onClick={onReset} disabled={running}>
          Reset template
        </button>
      </div>
      {!ready && !error && <p className="mt-3 text-xs text-muted">Loading Python. The first time is a large download.</p>}
      {running && (
        <div className="mt-3 h-1 bg-raise">
          <div className="h-full bg-gold" style={{ width: `${Math.max(4, ratio * 100)}%` }} />
        </div>
      )}
      {error && <p className="mt-3 whitespace-pre-wrap font-mono text-xs leading-relaxed text-ask">{error}</p>}
      {log && <pre className="mt-3 max-h-28 overflow-auto font-mono text-[11px] leading-relaxed text-muted">{log}</pre>}
      <p className="mt-4 text-xs text-muted">
        <a className="underline decoration-line underline-offset-2 hover:text-ink" href={trainUrl} download>
          Training CSV
        </a>
        <span className="px-2 text-dim">/</span>
        <a className="underline decoration-line underline-offset-2 hover:text-ink" href={testUrl} download>
          Test CSV
        </a>
      </p>
    </section>
  );
}
