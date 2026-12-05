import { midPrice } from "./match.ts";
import type { Tick } from "./types.ts";

export function basketNav(tick: Tick, legs: readonly string[]): number | null {
  let sum = 0;
  for (const leg of legs) {
    const book = tick.books[leg];
    if (!book || book.bids.length === 0 || book.asks.length === 0) return null;
    sum += midPrice(book);
  }
  return sum;
}

export function fundPremium(tick: Tick, fund: string, legs: readonly string[]): number | null {
  const book = tick.books[fund];
  if (!book || book.bids.length === 0 || book.asks.length === 0) return null;
  const nav = basketNav(tick, legs);
  if (nav === null) return null;
  return midPrice(book) - nav;
}

export function maxDrawdown(pnls: readonly number[]): number {
  let peak = pnls[0] ?? 0;
  let worst = 0;
  for (const pnl of pnls) {
    if (pnl > peak) peak = pnl;
    const drop = peak - pnl;
    if (drop > worst) worst = drop;
  }
  return worst;
}
