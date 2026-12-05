import { applyTick, emptyState, markToMarket } from "./match.ts";
import type { Fill, Order, RestingOrder, Tick } from "./types.ts";

export interface Frame {
  index: number;
  pnl: number;
  cash: number;
  positions: Record<string, number>;
  resting: RestingOrder[];
  fills: Fill[];
}

export function replayTo(
  tape: readonly Tick[],
  ordersByTick: readonly (readonly Order[])[],
  symbols: readonly string[],
  limits: Readonly<Record<string, number>>,
  endIndex: number,
): { pnls: number[]; frame: Frame } {
  const state = emptyState(symbols);
  const pnls: number[] = [];
  if (tape.length === 0) {
    return {
      pnls,
      frame: { index: 0, pnl: 0, cash: 0, positions: { ...state.positions }, resting: [], fills: [] },
    };
  }
  const last = Math.max(0, Math.min(endIndex, tape.length - 1));
  for (let index = 0; index <= last; index += 1) {
    applyTick(state, tape[index], ordersByTick[index] ?? [], limits);
    pnls.push(markToMarket(state, tape[index]));
  }
  return {
    pnls,
    frame: {
      index: last,
      pnl: pnls[last] ?? 0,
      cash: state.cash,
      positions: { ...state.positions },
      resting: state.resting.map((order) => ({ ...order })),
      fills: state.fills.slice(),
    },
  };
}
