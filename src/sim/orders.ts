import type { Order, Side } from "./types.ts";

const QTY_CAP = 500;

export function ordersFromJson(json: string, symbols: readonly string[]): Order[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const known = new Set(symbols);
  const orders: Order[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const symbol = typeof record.symbol === "string" ? record.symbol : "";
    const side: Side | null = record.side === "buy" || record.side === "sell" ? record.side : null;
    const qty = Math.floor(Number(record.qty));
    if (!known.has(symbol) || !side || !Number.isFinite(qty) || qty <= 0) continue;
    const order: Order = { symbol, side, qty: Math.min(qty, QTY_CAP) };
    if (record.price !== undefined && record.price !== null && record.price !== "") {
      const price = Number(record.price);
      if (Number.isFinite(price)) order.price = Math.round(price * 100);
    }
    orders.push(order);
  }
  return orders;
}
