export function formatMoney(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  const whole = Math.floor(abs / 100);
  const fraction = abs % 100;
  return `${sign}${whole.toLocaleString("en-US")}.${fraction.toString().padStart(2, "0")}`;
}

export function formatPnl(cents: number): string {
  if (cents > 0) return `+${formatMoney(cents)}`;
  return formatMoney(cents);
}

export function fillSentence(fill: { side: "buy" | "sell"; qty: number; symbol: string; price: number }): string {
  const verb = fill.side === "buy" ? "Bought" : "Sold";
  return `${verb} ${fill.qty} ${fill.symbol} at ${formatMoney(fill.price)}`;
}
