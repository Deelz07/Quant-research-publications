import type { Book, Level, Tick } from "./types.ts";

const COLUMNS = [
  "timestamp",
  "symbol",
  "bid_px_1",
  "bid_sz_1",
  "bid_px_2",
  "bid_sz_2",
  "bid_px_3",
  "bid_sz_3",
  "ask_px_1",
  "ask_sz_1",
  "ask_px_2",
  "ask_sz_2",
  "ask_px_3",
  "ask_sz_3",
  "mid",
] as const;

function cents(value: string): number {
  return Math.round(Number(value) * 100);
}

function level(price: string, size: string): Level {
  return { price: cents(price), size: Math.round(Number(size)) };
}

export function parseTape(csv: string): Tick[] {
  const lines = csv.trim().split(/\r?\n/);
  if (lines.length === 0) return [];
  const header = lines[0].split(",");
  if (header.join(",") !== COLUMNS.join(",")) {
    throw new Error("This tape does not use the Floor column layout.");
  }
  const byTime = new Map<number, Tick>();
  for (let row = 1; row < lines.length; row += 1) {
    if (lines[row].trim() === "") continue;
    const cell = lines[row].split(",");
    if (cell.length !== COLUMNS.length) {
      throw new Error(`Row ${row + 1} is missing columns.`);
    }
    const timestamp = Math.round(Number(cell[0]));
    const symbol = cell[1];
    const book: Book = {
      bids: [level(cell[2], cell[3]), level(cell[4], cell[5]), level(cell[6], cell[7])],
      asks: [level(cell[8], cell[9]), level(cell[10], cell[11]), level(cell[12], cell[13])],
    };
    book.bids.sort((a, b) => b.price - a.price);
    book.asks.sort((a, b) => a.price - b.price);
    let tick = byTime.get(timestamp);
    if (!tick) {
      tick = { timestamp, books: {} };
      byTime.set(timestamp, tick);
    }
    tick.books[symbol] = book;
  }
  return [...byTime.values()].sort((a, b) => a.timestamp - b.timestamp);
}
