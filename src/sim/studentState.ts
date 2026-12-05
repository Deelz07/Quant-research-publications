import { midPrice } from "./match.ts";
import { basketNav, fundPremium } from "./market.ts";
import type { SimState, Tick } from "./types.ts";

export interface StudentState {
  timestamp: number;
  premium: number | null;
  nav: number | null;
  cash: number;
  position: Record<string, number>;
  mid: Record<string, number>;
  best_bid: Record<string, number>;
  best_ask: Record<string, number>;
}

function dollars(cents: number): number {
  return cents / 100;
}

export function studentState(
  state: SimState,
  tick: Tick,
  symbols: readonly string[],
  etf: { fund: string; legs: string[] } | null,
): StudentState {
  const position: Record<string, number> = {};
  const mid: Record<string, number> = {};
  const bestBid: Record<string, number> = {};
  const bestAsk: Record<string, number> = {};
  for (const symbol of symbols) {
    position[symbol] = state.positions[symbol] ?? 0;
    const book = tick.books[symbol];
    if (!book || book.bids.length === 0 || book.asks.length === 0) continue;
    mid[symbol] = dollars(midPrice(book));
    bestBid[symbol] = dollars(book.bids[0].price);
    bestAsk[symbol] = dollars(book.asks[0].price);
  }
  let nav: number | null = null;
  let premium: number | null = null;
  if (etf) {
    const navCents = basketNav(tick, etf.legs);
    const premiumCents = fundPremium(tick, etf.fund, etf.legs);
    nav = navCents === null ? null : dollars(navCents);
    premium = premiumCents === null ? null : dollars(premiumCents);
  }
  return {
    timestamp: tick.timestamp,
    premium,
    nav,
    cash: dollars(state.cash),
    position,
    mid,
    best_bid: bestBid,
    best_ask: bestAsk,
  };
}
