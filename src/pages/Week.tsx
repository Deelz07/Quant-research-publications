import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlgoPanel } from "../components/AlgoPanel.tsx";
import { Desk } from "../components/Desk.tsx";
import { Header } from "../components/Header.tsx";
import { ScorePanel } from "../components/ScorePanel.tsx";
import { formatPnl } from "../lib/format.ts";
import { loadScores, recordScore, type ScoreField, type Scorebook } from "../lib/scores.ts";
import { buttonClass, buttonOnClass } from "../lib/styles.ts";
import { useAlgo } from "../lib/useAlgo.ts";
import { useTape } from "../lib/useTape.ts";
import { replayTo } from "../sim/replay.ts";
import type { DatasetName } from "../sim/protocol.ts";
import type { Order, Side } from "../sim/types.ts";
import { EtfGuide } from "../weeks/EtfGuide.tsx";
import { isPlayable, weekById, type WeekDefinition } from "../weeks/registry.ts";
import { TutorialGuide } from "../weeks/TutorialGuide.tsx";
import { templateFor } from "../weeks/templates.ts";

const EMPTY_ORDERS: Order[][] = [];
const ROUND_MS = 30_000;

type Tab = "guide" | "trade" | "code";

interface Session {
  manualCursor: number;
  algoCursor: number;
  manual: Order[][];
  algo: Order[][] | null;
}

function blankSession(): Session {
  return { manualCursor: 0, algoCursor: 0, manual: [], algo: null };
}

export function WeekPage() {
  const { weekId } = useParams();
  const week = weekById(weekId);
  if (!week) {
    return (
      <div className="min-h-screen bg-floor">
        <Header />
        <main className="mx-auto max-w-xl px-5 py-16">
          <h1 className="font-display text-4xl">That week is not on the desk.</h1>
          <Link to="/" className="mt-6 inline-block text-sm text-gold underline underline-offset-2">
            Back to the weeks
          </Link>
        </main>
      </div>
    );
  }
  if (!isPlayable(week)) {
    return (
      <div className="min-h-screen bg-floor">
        <Header />
        <main className="mx-auto max-w-xl px-5 py-16">
          <p className="text-xs uppercase tracking-[0.16em] text-gold">Later</p>
          <h1 className="mt-2 font-display text-4xl">{week.title}</h1>
          <p className="mt-4 leading-relaxed text-muted">{week.teaser}</p>
          <Link to="/" className="mt-6 inline-block text-sm text-gold underline underline-offset-2">
            Back to the weeks
          </Link>
        </main>
      </div>
    );
  }
  return <WeekSession key={week.id} week={week} />;
}

function WeekSession({
  week,
}: {
  week: WeekDefinition & {
    trainUrl: string;
    testUrl: string;
    manualTrainUrl: string;
    manualTestUrl: string;
  };
}) {
  const train = useTape(week.trainUrl);
  const test = useTape(week.testUrl);
  const manualTrain = useTape(week.manualTrainUrl);
  const manualTest = useTape(week.manualTestUrl);
  const [tab, setTab] = useState<Tab>("guide");
  const [dataset, setDataset] = useState<DatasetName>("train");
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [qty, setQty] = useState(1);
  const [symbol, setSymbol] = useState(week.products[0]?.symbol ?? "");
  const [sessions, setSessions] = useState<Record<DatasetName, Session>>({
    train: blankSession(),
    test: blankSession(),
  });
  const [codeOn, setCodeOn] = useState(false);
  const [roundOn, setRoundOn] = useState(false);
  const [roundLeft, setRoundLeft] = useState(ROUND_MS);
  const [clock, setClock] = useState(0);
  const [manualDone, setManualDone] = useState<Record<DatasetName, boolean>>({
    train: false,
    test: false,
  });
  const [scores, setScores] = useState<Scorebook>(() => loadScores());
  const storageKey = `floor-code-${week.id}`;
  const [code, setCode] = useState(() => localStorage.getItem(storageKey) ?? templateFor(week.id));
  const seenResult = useRef(-1);
  const symbols = useMemo(() => week.products.map((product) => product.symbol), [week]);
  const onAlgoResult = useCallback(
    (outcome: { id: number; which: DatasetName; orders: Order[][]; log: string }) => {
      if (seenResult.current === outcome.id) return;
      const chosen = outcome.which === "train" ? train.tape : test.tape;
      if (!chosen) return;
      seenResult.current = outcome.id;
      const played = replayTo(chosen, outcome.orders, symbols, week.positionLimits, chosen.length - 1);
      setSessions((prev) => ({
        ...prev,
        [outcome.which]: {
          ...prev[outcome.which],
          algo: outcome.orders,
          algoCursor: chosen.length - 1,
        },
      }));
      setDataset(outcome.which);
      const field: ScoreField = outcome.which === "train" ? "algoTrain" : "algoTest";
      setScores((prev) => {
        const next = recordScore(week.id, field, played.frame.pnl);
        if (prev.weeks[week.id]?.[field] === next.weeks[week.id]?.[field]) return prev;
        return next;
      });
    },
    [symbols, test.tape, train.tape, week],
  );
  const algo = useAlgo(codeOn, onAlgoResult);
  const algoTape = dataset === "train" ? train.tape : test.tape;
  const manualTape = dataset === "train" ? manualTrain.tape : manualTest.tape;
  const tape = tab === "code" ? algoTape : manualTape;
  const tapeError =
    tab === "code"
      ? dataset === "train"
        ? train.error
        : test.error
      : dataset === "train"
        ? manualTrain.error
        : manualTest.error;
  const session = sessions[dataset];
  const cursor = tab === "code" ? session.algoCursor : session.manualCursor;
  const orders = tab === "code" ? (session.algo ?? EMPTY_ORDERS) : session.manual;
  const atEnd = Boolean(algoTape && session.algoCursor >= algoTape.length - 1);
  const isPlaying = tab === "code" && playing && !atEnd;
  const roundIndex = session.manualCursor;

  useEffect(() => {
    localStorage.setItem(storageKey, code);
  }, [code, storageKey]);

  useEffect(() => {
    if (!isPlaying || !algoTape) return;
    const timer = window.setInterval(() => {
      setSessions((prev) => {
        const current = prev[dataset];
        if (current.algoCursor >= algoTape.length - 1) return prev;
        return {
          ...prev,
          [dataset]: {
            ...current,
            algoCursor: Math.min(algoTape.length - 1, current.algoCursor + speed),
          },
        };
      });
    }, 200);
    return () => window.clearInterval(timer);
  }, [algoTape, dataset, isPlaying, speed]);

  // clock bumps only when a round starts. Clicks update the session and must not restart the 30s.
  useEffect(() => {
    if (tab !== "trade" || !roundOn || !manualTape) return;
    const started = performance.now();
    const index = roundIndex;
    const last = manualTape.length - 1;
    let settled = false;
    const timer = window.setInterval(() => {
      const left = Math.max(0, ROUND_MS - (performance.now() - started));
      setRoundLeft(left);
      if (left > 0 || settled) return;
      settled = true;
      window.clearInterval(timer);
      if (index >= last) {
        setRoundOn(false);
        setManualDone((prev) => ({ ...prev, [dataset]: true }));
        return;
      }
      setSessions((prev) => {
        const current = prev[dataset];
        return {
          ...prev,
          [dataset]: { ...current, manualCursor: Math.min(last, current.manualCursor + 1) },
        };
      });
      setRoundLeft(ROUND_MS);
      setClock((value) => value + 1);
    }, 100);
    return () => window.clearInterval(timer);
  }, [clock, dataset, manualTape, roundIndex, roundOn, tab]);

  const view = useMemo(() => {
    if (!tape) return null;
    return replayTo(tape, orders, symbols, week.positionLimits, cursor);
  }, [cursor, orders, symbols, tape, week.positionLimits]);

  useEffect(() => {
    if (tab !== "trade" || !manualTape || !manualDone[dataset]) return;
    const current = sessions[dataset];
    const played = replayTo(manualTape, current.manual, symbols, week.positionLimits, current.manualCursor);
    if (played.frame.fills.length === 0) return;
    const field: ScoreField = dataset === "train" ? "manualTrain" : "manualTest";
    setScores((prev) => {
      const next = recordScore(week.id, field, played.frame.pnl);
      if (prev.weeks[week.id]?.[field] === next.weeks[week.id]?.[field]) return prev;
      return next;
    });
  }, [dataset, manualDone, manualTape, sessions, symbols, tab, week]);

  function openTab(next: Tab) {
    setTab(next);
    setPlaying(false);
    if (next !== "trade") {
      setRoundOn(false);
      setRoundLeft(ROUND_MS);
    }
    if (next === "code") setCodeOn(true);
  }

  function chooseDataset(next: DatasetName) {
    setDataset(next);
    setPlaying(false);
    setRoundOn(false);
    setRoundLeft(ROUND_MS);
  }

  function moveCursor(next: number | ((current: number) => number)) {
    setSessions((prev) => {
      const current = prev[dataset];
      const resolved = typeof next === "function" ? next(current.algoCursor) : next;
      const limit = algoTape?.length ?? 1;
      const cursorNext = Math.max(0, Math.min(limit - 1, resolved));
      return { ...prev, [dataset]: { ...current, algoCursor: cursorNext } };
    });
  }

  function togglePlay() {
    if (!algoTape || tab !== "code") return;
    if (isPlaying) {
      setPlaying(false);
      return;
    }
    if (session.algoCursor >= algoTape.length - 1) moveCursor(0);
    setPlaying(true);
  }

  function startRound() {
    if (manualDone[dataset] || !manualTape) return;
    setRoundLeft(ROUND_MS);
    setRoundOn(true);
    setClock((value) => value + 1);
  }

  function nextRound() {
    if (!manualTape || !roundOn || manualDone[dataset]) return;
    const last = manualTape.length - 1;
    if (session.manualCursor >= last) {
      setRoundOn(false);
      setRoundLeft(0);
      setManualDone((prev) => ({ ...prev, [dataset]: true }));
      return;
    }
    setSessions((prev) => {
      const current = prev[dataset];
      return {
        ...prev,
        [dataset]: { ...current, manualCursor: Math.min(last, current.manualCursor + 1) },
      };
    });
    setRoundLeft(ROUND_MS);
    setClock((value) => value + 1);
  }

  function resetManual() {
    setPlaying(false);
    setRoundOn(false);
    setRoundLeft(ROUND_MS);
    setClock((value) => value + 1);
    setManualDone((prev) => ({ ...prev, [dataset]: false }));
    setSessions((prev) => ({
      ...prev,
      [dataset]: { ...prev[dataset], manual: [], manualCursor: 0 },
    }));
  }

  function take(name: string, side: Side, price: number) {
    if (tab !== "trade" || !roundOn || manualDone[dataset]) return;
    setSessions((prev) => {
      const current = prev[dataset];
      const manual = current.manual.slice();
      while (manual.length <= current.manualCursor) manual.push([]);
      manual[current.manualCursor] = [...(manual[current.manualCursor] ?? []), { symbol: name, side, qty, price }];
      return { ...prev, [dataset]: { ...current, manual } };
    });
  }

  function runCode(which: DatasetName) {
    const chosen = which === "train" ? train.tape : test.tape;
    if (!chosen) return;
    setPlaying(false);
    setDataset(which);
    algo.run({
      which,
      code,
      tape: chosen,
      symbols,
      limits: week.positionLimits,
      etf: week.etf ?? null,
    });
  }

  const scoreField: ScoreField =
    tab === "code"
      ? dataset === "train"
        ? "algoTrain"
        : "algoTest"
      : dataset === "train"
        ? "manualTrain"
        : "manualTest";
  const saved = scores.weeks[week.id]?.[scoreField];

  return (
    <div className="min-h-screen bg-floor">
      <Header />
      <main className="mx-auto max-w-[1440px] px-4 pb-10">
        <div className="flex flex-wrap items-end justify-between gap-4 py-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-gold">{week.duration}</p>
            <h1 className="font-display text-4xl leading-none">{week.title}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(["guide", "trade", "code"] as const).map((item) => (
              <button
                key={item}
                type="button"
                className={tab === item ? buttonOnClass : buttonClass}
                onClick={() => openTab(item)}
              >
                {item === "guide" ? "Guide" : item === "trade" ? "Trade" : "Code"}
              </button>
            ))}
            {tab !== "guide" && (
              <span className="ml-1 flex gap-1">
                {(["train", "test"] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={dataset === item ? buttonOnClass : buttonClass}
                    onClick={() => chooseDataset(item)}
                  >
                    {item === "train" ? "Train" : "Test"}
                  </button>
                ))}
              </span>
            )}
          </div>
        </div>
        {tab !== "guide" && (
          <p className="mb-3 text-sm text-muted">
            {tab === "trade"
              ? dataset === "train"
                ? "Six rounds, 30 seconds each. The book stays still while you click."
                : "Six different rounds, 30 seconds each. Same rules, new books."
              : dataset === "train"
                ? "The long tape for code. Try the idea here."
                : "The long tape for code. A day you have not been tuning on."}
            {saved !== undefined && (
              <span className="ml-3 font-mono text-ink">
                Best {formatPnl(saved)}
              </span>
            )}
          </p>
        )}
        {tab === "guide" &&
          (week.kind === "etf" ? (
            <EtfGuide
              trainUrl={week.trainUrl}
              testUrl={week.testUrl}
              onTrade={() => openTab("trade")}
              onCode={() => openTab("code")}
            />
          ) : (
            <TutorialGuide
              trainUrl={week.trainUrl}
              testUrl={week.testUrl}
              onTrade={() => openTab("trade")}
              onCode={() => openTab("code")}
            />
          ))}
        {tab !== "guide" && tapeError && <p className="text-ask">{tapeError}</p>}
        {tab !== "guide" && !tape && !tapeError && <p className="text-muted">Loading the day…</p>}
        {tab !== "guide" && tape && view && (
          <div className={tab === "code" ? "grid items-start gap-3 xl:grid-cols-[340px_minmax(0,1fr)]" : ""}>
            {tab === "code" && (
              <div className="xl:sticky xl:top-4">
                <AlgoPanel
                  code={code}
                  running={algo.running}
                  ready={algo.ready}
                  progress={algo.progress}
                  error={algo.error}
                  log={algo.log}
                  trainUrl={week.trainUrl}
                  testUrl={week.testUrl}
                  onCode={setCode}
                  onRun={runCode}
                  onStop={algo.stop}
                  onReset={() => setCode(templateFor(week.id))}
                />
              </div>
            )}
            <Desk
              week={week}
              tape={tape}
              cursor={cursor}
              frame={view.frame}
              pnls={view.pnls}
              symbol={symbol}
              qty={qty}
              interactive={tab === "trade" && roundOn && !manualDone[dataset]}
              playing={isPlaying}
              speed={speed}
              onSymbol={setSymbol}
              onQty={setQty}
              onTake={take}
              onRest={take}
              onToggle={togglePlay}
              onSpeed={setSpeed}
              onStep={(delta) => {
                setPlaying(false);
                moveCursor((current) => current + delta);
              }}
              onScrub={(index) => {
                setPlaying(false);
                moveCursor(index);
              }}
              onReset={resetManual}
              rounds={
                tab === "trade"
                  ? {
                      round: cursor + 1,
                      rounds: tape.length,
                      secondsLeft: roundLeft,
                      seconds: ROUND_MS / 1000,
                      running: roundOn,
                      done: manualDone[dataset],
                      onStart: startRound,
                      onNext: nextRound,
                    }
                  : null
              }
            />
          </div>
        )}
        <details className="mt-8 border border-line bg-panel px-4 py-3">
          <summary className="cursor-pointer text-sm text-muted">Scores on this laptop</summary>
          <ScorePanel book={scores} onChange={setScores} compact />
        </details>
      </main>
    </div>
  );
}
