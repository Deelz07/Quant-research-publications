import type { Side } from "./types.ts";

export interface HedgeLine {
  symbol: string;
  side: Side;
  qty: number;
}

export function hedgeSlip(
  positions: Readonly<Record<string, number>>,
  fund: string,
  legs: readonly string[],
): HedgeLine[] {
  const held = positions[fund] ?? 0;
  const lines: HedgeLine[] = [];
  for (const symbol of legs) {
    const delta = -held - (positions[symbol] ?? 0);
    if (delta > 0) lines.push({ symbol, side: "buy", qty: delta });
    else if (delta < 0) lines.push({ symbol, side: "sell", qty: -delta });
  }
  return lines;
}

function joinList(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
}

export function hedgeSentence(
  positions: Readonly<Record<string, number>>,
  fund: string,
  legs: readonly string[],
): string {
  const held = positions[fund] ?? 0;
  const fundBit =
    held > 0 ? `Long ${held} ${fund}.` : held < 0 ? `Short ${-held} ${fund}.` : `Flat ${fund}.`;
  const lines = hedgeSlip(positions, fund, legs);
  if (lines.length === 0) return `${fundBit} The basket is hedged.`;
  const sameSide = lines.every((line) => line.side === lines[0].side);
  const ticket = sameSide
    ? `${lines[0].side} ${joinList(lines.map((line) => `${line.qty} ${line.symbol}`))}`
    : joinList(lines.map((line) => `${line.side} ${line.qty} ${line.symbol}`));
  return `${fundBit} To be flat the basket, ${ticket}.`;
}
