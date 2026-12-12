import { useEffect, useMemo } from "react";
import { fillSentence, formatMoney, formatPnl } from "../lib/format.ts";
import { buttonClass } from "../lib/styles.ts";
import { etfBanner, tutorialBanner } from "../sim/banner.ts";
import { hedgeSentence } from "../sim/hedge.ts";
import { midPrice } from "../sim/match.ts";
import { basketNav, fundPremium, maxDrawdown } from "../sim/market.ts";
import type { Frame } from "../sim/replay.ts";
import type { Fill, Side, Tick } from "../sim/types.ts";
import type { WeekDefinition } from "../weeks/registry.ts";
import { OrderBook } from "./OrderBook.tsx";
import { PlaybackBar, RoundBar } from "./PlaybackBar.tsx";
import { PriceChart, type ChartPoint } from "./PriceChart.tsx";

export interface RoundClock {
  round: number;
  rounds: number;
  secondsLeft: number;
  seconds: number;
  running: boolean;
  done: boolean;
  onStart: () => void;
  onNext: () => void;
}

function groupFills(fills: Fill[]): Fill[] {
  const grouped: Fill[] = [];
  for (const fill of fills) {
    const previous = grouped[grouped.length - 1];
    if (
      previous &&
      previous.timestamp === fill.timestamp &&
      previous.symbol === fill.symbol &&
      previous.side === fill.side
    ) {
      const qty = previous.qty + fill.qty;
      const price = Math.round((previous.price * previous.qty + fill.price * fill.qty) / qty);
      grouped[grouped.length - 1] = { ...previous, qty, price };
    } else {
      grouped.push({ ...fill });
    }
  }
  return grouped;
}

export function Desk({
  week,
  tape,
  cursor,
  frame,
  pnls,
  symbol,
  qty,
  interactive,
  playing,
  speed,
  onSymbol,
  onQty,
  onTake,
  onRest,
  onToggle,
  onSpeed,
  onStep,
  onScrub,
  onReset,
  rounds = null,
  showBanner = true,
  showHedge = true,
  haltedSymbol = null,
}: {
  week: WeekDefinition;
  tape: Tick[];
  cursor: number;
  frame: Frame;
  pnls: number[];
  symbol: string;
  qty: number;
  interactive: boolean;
  playing: boolean;
  speed: number;
  onSymbol: (symbol: string) => void;
  onQty: (qty: number) => void;
  onTake: (symbol: string, side: Side, price: number) => void;
  onRest: (symbol: string, side: Side, price: number) => void;
  onToggle: () => void;
  onSpeed: (speed: number) => void;
  onStep: (delta: number) => void;
  onScrub: (index: number) => void;
  onReset: () => void;
  rounds?: RoundClock | null;
  showBanner?: boolean;
  showHedge?: boolean;
  haltedSymbol?: string | null;
}) {
  const tick = tape[Math.min(cursor, tape.length - 1)];
  const primary = week.etf?.fund ?? week.products[0]?.symbol ?? "";
  const fair = week.fairValue?.[primary];

  const tapeMode = rounds == null;
  useEffect(() => {
    if (!tapeMode) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable) return;
      }
      if (event.code === "Space") {
        event.preventDefault();
        onToggle();
      } else if (event.code === "ArrowRight") {
        onStep(1);
      } else if (event.code === "ArrowLeft") {
        onStep(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onStep, onToggle, tapeMode]);

  const model = useMemo(() => {
    const points: ChartPoint[] = [];
    for (const point of tape.slice(0, cursor + 1)) {
      if (week.etf) {
        const fundBook = point.books[week.etf.fund];
        const nav = basketNav(point, week.etf.legs);
        const premium = fundPremium(point, week.etf.fund, week.etf.legs);
        if (!fundBook || nav === null || premium === null) continue;
        points.push({
          time: point.timestamp,
          primary: midPrice(fundBook) / 100,
          secondary: nav / 100,
          lower: premium / 100,
        });
      } else if (fair !== undefined) {
        const book = point.books[primary];
        if (!book) continue;
        const mid = midPrice(book);
        points.push({
          time: point.timestamp,
          primary: mid / 100,
          lower: (mid - fair) / 100,
        });
      }
    }
    const markers = frame.fills
      .filter((fill) => fill.symbol === primary)
      .map((fill) => ({ time: fill.timestamp, side: fill.side }));
    return { points, markers };
  }, [cursor, fair, frame.fills, primary, tape, week.etf]);

  let banner = "The book is loading.";
  if (tick && week.etf && week.crossingCost !== undefined) {
    const premium = fundPremium(tick, week.etf.fund, week.etf.legs);
    if (premium !== null) banner = etfBanner(week.etf.fund, premium, week.crossingCost);
  } else if (tick && fair !== undefined) {
    banner = tutorialBanner(tick.books[primary], fair);
  }
  const hedge =
    week.etf && tick ? hedgeSentence(frame.positions, week.etf.fund, week.etf.legs) : null;
  const drawdown = maxDrawdown(pnls);
  const blotter = groupFills(frame.fills).slice(-6).reverse();

  return (
    <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-3">
          <Metric label="Profit" value={formatPnl(frame.pnl)} tone={frame.pnl} />
          <Metric label="Max drawdown" value={formatMoney(drawdown)} />
          <Metric
            label={`${primary} position`}
            value={`${frame.positions[primary] ?? 0} / ${week.positionLimits[primary] ?? 0}`}
          />
        </div>
        {(showBanner || showHedge || haltedSymbol) && (
          <div
            className="border border-line bg-panel px-3 py-2 text-sm leading-relaxed"
            style={{ borderLeftWidth: 3, borderLeftColor: "#d6b25e" }}
          >
            {showBanner && banner}
            {showHedge && hedge && <p className="mt-1 font-mono text-xs text-gold">{hedge}</p>}
            {haltedSymbol && (
              <p className={showBanner || showHedge ? "mt-1" : undefined}>
                {haltedSymbol} is halted this round. Skip it. A fund trade cannot be hedged.
              </p>
            )}
          </div>
        )}
        <PriceChart
          points={model.points}
          markers={model.markers}
          primaryTitle={primary}
          secondaryTitle={week.etf ? "NAV" : undefined}
          lowerTitle={week.etf ? "Premium" : "Distance from fair"}
          fairValue={fair !== undefined ? fair / 100 : undefined}
          timeName={rounds ? "Round" : "Tick"}
        />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {week.products.map((product) => {
            const position = frame.positions[product.symbol] ?? 0;
            const limit = week.positionLimits[product.symbol] ?? 1;
            const ratio = Math.max(-1, Math.min(1, position / limit));
            return (
              <button
                key={product.symbol}
                type="button"
                onClick={() => onSymbol(product.symbol)}
                className={`border px-2 py-2 text-left ${symbol === product.symbol ? "border-gold" : "border-line"}`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-xs">{product.symbol}</span>
                  <span className="font-mono text-sm">
                    {position > 0 ? `+${position}` : position} <span className="text-dim">/ {limit}</span>
                  </span>
                </div>
                <div className="relative mt-2 h-1.5 bg-raise">
                  <span className="absolute left-1/2 top-0 h-full w-px bg-line" />
                  <span
                    className={`absolute top-0 h-full ${position >= 0 ? "bg-bid" : "bg-ask"}`}
                    style={
                      position >= 0
                        ? { left: "50%", width: `${ratio * 50}%` }
                        : { right: "50%", width: `${-ratio * 50}%` }
                    }
                  />
                </div>
              </button>
            );
          })}
        </div>
        <div className="border border-line bg-panel p-3">
          {rounds ? (
            <RoundBar
              round={rounds.round}
              rounds={rounds.rounds}
              secondsLeft={rounds.secondsLeft}
              seconds={rounds.seconds}
              running={rounds.running}
              done={rounds.done}
              onStart={rounds.onStart}
              onNext={rounds.onNext}
            />
          ) : (
            <PlaybackBar
              cursor={cursor}
              length={tape.length}
              playing={playing}
              speed={speed}
              onToggle={onToggle}
              onSpeed={onSpeed}
              onStep={onStep}
              onScrub={onScrub}
            />
          )}
          <p className="mt-2 text-[11px] text-dim">
            {rounds
              ? "The book stays still. Clicks count while the clock is running. Profit is saved when the last round ends."
              : "Space plays. Arrow keys step. This is the long tape."}
          </p>
        </div>
        <div className="border border-line bg-panel">
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <h2 className="text-xs uppercase tracking-[0.14em] text-muted">Blotter</h2>
            {(interactive || rounds) && (
              <button type="button" className={buttonClass} onClick={onReset}>
                Reset day
              </button>
            )}
          </div>
          {blotter.length === 0 ? (
            <p className="px-3 py-3 text-sm text-muted">No trades yet.</p>
          ) : (
            <ul>
              {blotter.map((fill, index) => (
                <li key={`${fill.timestamp}-${fill.symbol}-${fill.side}-${index}`} className="border-t border-line px-3 py-1.5 font-mono text-sm">
                  <span className="mr-3 text-dim">{rounds ? `R${fill.timestamp}` : fill.timestamp}</span>
                  {fillSentence(fill)}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <OrderBook
        symbols={week.products}
        symbol={symbol}
        book={tick?.books[symbol]}
        qty={qty}
        resting={frame.resting}
        interactive={interactive}
        halted={haltedSymbol === symbol}
        hint={
          haltedSymbol === symbol
            ? undefined
            : rounds
              ? rounds.done
                ? "The rounds are over. Reset the day to trade them again."
                : rounds.running
                  ? undefined
                  : rounds.seconds > 0
                    ? "Press Start. This book stays still until the clock runs out."
                    : "Press Start. The book stays until you move on."
              : undefined
        }
        onSymbol={onSymbol}
        onQty={onQty}
        onTake={onTake}
        onRest={onRest}
      />
    </div>
  );
}

function Metric({ label, value, tone = 0 }: { label: string; value: string; tone?: number }) {
  const color = tone > 0 ? "text-bid" : tone < 0 ? "text-ask" : "text-ink";
  return (
    <div className="border border-line bg-panel px-3 py-2">
      <div className="text-[11px] uppercase tracking-[0.14em] text-muted">{label}</div>
      <div className={`mt-1 font-mono text-xl ${color}`}>{value}</div>
    </div>
  );
}
