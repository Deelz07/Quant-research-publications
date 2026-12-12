import { buttonClass, buttonOnClass } from "../lib/styles.ts";

export function RoundBar({
  round,
  rounds,
  secondsLeft,
  seconds,
  running,
  done,
  onStart,
  onNext,
}: {
  round: number;
  rounds: number;
  secondsLeft: number;
  seconds: number;
  running: boolean;
  done: boolean;
  onStart: () => void;
  onNext: () => void;
}) {
  const left = Math.ceil(secondsLeft / 1000);
  const timed = seconds > 0;
  const fraction = !running && !done ? 1 : !timed ? 1 : secondsLeft / (seconds * 1000);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="min-w-36 flex-1">
        <div className="flex items-baseline justify-between font-mono text-sm">
          <span>
            Round {round} <span className="text-dim">/ {rounds}</span>
          </span>
          <span className={done ? "text-gold" : "text-ink"}>
            {done ? "Done" : running ? (timed ? `${left}s` : "Open") : "Ready"}
          </span>
        </div>
        <div className="mt-2 h-1.5 bg-raise">
          <div className="h-full bg-gold" style={{ width: `${Math.max(0, Math.min(100, fraction * 100))}%` }} />
        </div>
      </div>
      {!done && (
        <button type="button" className={running ? buttonClass : buttonOnClass} onClick={running ? onNext : onStart}>
          {running ? "Next round" : "Start"}
        </button>
      )}
    </div>
  );
}

const SPEEDS = [1, 5, 10, 25];

export function PlaybackBar({
  cursor,
  length,
  playing,
  speed,
  onToggle,
  onSpeed,
  onStep,
  onScrub,
}: {
  cursor: number;
  length: number;
  playing: boolean;
  speed: number;
  onToggle: () => void;
  onSpeed: (speed: number) => void;
  onStep: (delta: number) => void;
  onScrub: (index: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={buttonClass} onClick={onToggle}>
        {playing ? "Pause" : "Play"}
      </button>
      <button type="button" className={buttonClass} onClick={() => onStep(-1)} aria-label="Previous tick">
        Back
      </button>
      <button type="button" className={buttonClass} onClick={() => onStep(1)} aria-label="Next tick">
        Step
      </button>
      <input
        type="range"
        min={0}
        max={Math.max(0, length - 1)}
        value={Math.min(cursor, Math.max(0, length - 1))}
        onChange={(event) => onScrub(Number(event.target.value))}
        className="min-w-36 flex-1"
        aria-label="Tick"
      />
      <span className="font-mono text-xs text-muted">
        {length === 0 ? "0 / 0" : `${cursor + 1} / ${length}`}
      </span>
      <div className="flex gap-1">
        {SPEEDS.map((value) => (
          <button
            key={value}
            type="button"
            className={value === speed ? buttonOnClass : buttonClass}
            onClick={() => onSpeed(value)}
            aria-pressed={value === speed}
          >
            {value}×
          </button>
        ))}
      </div>
    </div>
  );
}
