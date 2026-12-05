import type { Book, Fill, Order, Side, SimState, Tick } from "./types.ts";

const RESTING_CAP = 200;

export function midPrice(book: Book): number {
  return Math.round((book.bids[0].price + book.asks[0].price) / 2);
}

export function emptyState(symbols: readonly string[]): SimState {
  const positions: Record<string, number> = {};
  for (const symbol of symbols) positions[symbol] = 0;
  return { cash: 0, positions, resting: [], fills: [], nextId: 1 };
}

export function markToMarket(state: SimState, tick: Tick): number {
  let pnl = state.cash;
  for (const [symbol, qty] of Object.entries(state.positions)) {
    if (qty === 0) continue;
    const book = tick.books[symbol];
    if (!book || book.bids.length === 0 || book.asks.length === 0) continue;
    pnl += qty * midPrice(book);
  }
  return pnl;
}

function room(state: SimState, symbol: string, side: Side, limit: number): number {
  const pos = state.positions[symbol] ?? 0;
  return side === "buy" ? limit - pos : limit + pos;
}

function take(
  state: SimState,
  tick: Tick,
  book: Book,
  symbol: string,
  side: Side,
  qty: number,
  limitPrice: number,
  positionLimit: number,
): number {
  const levels = side === "buy" ? book.asks : book.bids;
  let left = qty;
  for (const level of levels) {
    if (left <= 0) break;
    if (level.size <= 0) continue;
    const tradable = side === "buy" ? level.price <= limitPrice : level.price >= limitPrice;
    if (!tradable) break;
    const space = room(state, symbol, side, positionLimit);
    if (space <= 0) break;
    const qtyFill = Math.min(left, level.size, space);
    if (qtyFill <= 0) break;
    const signed = side === "buy" ? qtyFill : -qtyFill;
    state.positions[symbol] = (state.positions[symbol] ?? 0) + signed;
    state.cash -= signed * level.price;
    const fill: Fill = {
      timestamp: tick.timestamp,
      symbol,
      side,
      qty: qtyFill,
      price: level.price,
    };
    state.fills.push(fill);
    level.size -= qtyFill;
    left -= qtyFill;
  }
  return left;
}

/** Applies one tick in place. Books on `tick` are copied before sizes change. */
export function applyTick(
  state: SimState,
  tick: Tick,
  orders: readonly Order[],
  limits: Readonly<Record<string, number>>,
): void {
  const liquidity: Record<string, Book> = {};
  for (const [symbol, book] of Object.entries(tick.books)) {
    liquidity[symbol] = {
      bids: book.bids.map((level) => ({ ...level })),
      asks: book.asks.map((level) => ({ ...level })),
    };
  }

  const stillResting = [];
  for (const order of state.resting) {
    const book = liquidity[order.symbol];
    const limit = limits[order.symbol] ?? 0;
    if (!book) {
      stillResting.push(order);
      continue;
    }
    const left = take(state, tick, book, order.symbol, order.side, order.qty, order.price, limit);
    if (left > 0) stillResting.push({ ...order, qty: left });
  }
  state.resting = stillResting;

  for (const order of orders) {
    const qty = Math.floor(order.qty);
    if (qty <= 0) continue;
    const book = liquidity[order.symbol];
    const limit = limits[order.symbol] ?? 0;
    if (!book) continue;
    const quoted = order.price;
    const limitPrice =
      quoted === undefined
        ? order.side === "buy"
          ? Number.POSITIVE_INFINITY
          : Number.NEGATIVE_INFINITY
        : quoted;
    const left = take(state, tick, book, order.symbol, order.side, qty, limitPrice, limit);
    if (left > 0 && quoted !== undefined && state.resting.length < RESTING_CAP) {
      state.resting.push({
        id: state.nextId,
        symbol: order.symbol,
        side: order.side,
        qty: left,
        price: quoted,
        placedAt: tick.timestamp,
      });
      state.nextId += 1;
    }
  }
}
