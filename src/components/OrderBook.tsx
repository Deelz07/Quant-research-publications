import { useState } from "react";
import { formatMoney } from "../lib/format.ts";
import { buttonClass } from "../lib/styles.ts";
import type { Book, RestingOrder, Side } from "../sim/types.ts";

export function OrderBook({
  symbols,
  symbol,
  book,
  qty,
  resting,
  interactive,
  hint,
  halted = false,
  onSymbol,
  onQty,
  onTake,
  onRest,
}: {
  symbols: { symbol: string; name: string }[];
  symbol: string;
  book: Book | undefined;
  qty: number;
  resting: RestingOrder[];
  interactive: boolean;
  hint?: string;
  halted?: boolean;
  onSymbol: (symbol: string) => void;
  onQty: (qty: number) => void;
  onTake: (symbol: string, side: Side, price: number) => void;
  onRest: (symbol: string, side: Side, price: number) => void;
}) {
  const [restText, setRestText] = useState("");
  const asks = book ? [...book.asks].reverse() : [];
  const bids = book?.bids ?? [];
  const maxSize = Math.max(1, ...asks.map((level) => level.size), ...bids.map((level) => level.size));
  const mine = resting.filter((order) => order.symbol === symbol);

  function yours(side: Side, price: number): number {
    return mine.filter((order) => order.side === side && order.price === price).reduce((sum, order) => sum + order.qty, 0);
  }

  function restAt(side: Side, fallback: number | undefined) {
    const typed = Number(restText);
    const price = restText.trim() !== "" && Number.isFinite(typed) ? Math.round(typed * 100) : fallback;
    if (price === undefined) return;
    onRest(symbol, side, price);
  }

  return (
    <section className="border border-line bg-panel">
      <div className="flex flex-wrap gap-1 border-b border-line p-2">
        {symbols.map((product) => (
          <button
            key={product.symbol}
            type="button"
            onClick={() => onSymbol(product.symbol)}
            className={
              product.symbol === symbol
                ? "bg-raise px-2 py-1 font-mono text-xs text-gold"
                : "px-2 py-1 font-mono text-xs text-muted hover:text-ink"
            }
            title={product.name}
          >
            {product.symbol}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between px-3 py-2">
        <span className="text-[11px] uppercase tracking-[0.14em] text-muted">Shares</span>
        <div className="flex items-center gap-2 font-mono text-sm">
          <button
            type="button"
            className={buttonClass}
            onClick={() => onQty(Math.max(1, qty - 1))}
            disabled={!interactive}
            aria-label="Fewer shares"
          >
            −
          </button>
          <span className="w-6 text-center">{qty}</span>
          <button
            type="button"
            className={buttonClass}
            onClick={() => onQty(Math.min(20, qty + 1))}
            disabled={!interactive}
            aria-label="More shares"
          >
            +
          </button>
        </div>
      </div>
      <div className="border-t border-line">
        {halted ? (
          <p className="px-3 py-6 text-sm leading-relaxed text-muted">
            Halted this round. A fund trade cannot be hedged, so the round is a skip.
          </p>
        ) : null}
        {!halted &&
          asks.map((level) => (
            <LevelButton
              key={`ask-${level.price}`}
              side="ask"
              price={level.price}
              size={level.size}
              width={(level.size / maxSize) * 100}
              yours={yours("sell", level.price)}
              disabled={!interactive}
              onClick={() => onTake(symbol, "buy", level.price)}
            />
          ))}
        {!halted && (
          <div className="border-y border-line px-3 py-1 text-center font-mono text-[11px] text-dim">
            {book && book.asks[0] && book.bids[0]
              ? `spread ${formatMoney(book.asks[0].price - book.bids[0].price)}`
              : "no book"}
          </div>
        )}
        {!halted &&
          bids.map((level) => (
            <LevelButton
              key={`bid-${level.price}`}
              side="bid"
              price={level.price}
              size={level.size}
              width={(level.size / maxSize) * 100}
              yours={yours("buy", level.price)}
              disabled={!interactive}
              onClick={() => onTake(symbol, "sell", level.price)}
            />
          ))}
      </div>
      <p className="px-3 py-2 text-xs leading-relaxed text-muted">
        {hint ??
          (interactive
            ? "Click an offer to buy at that price or better. Click a bid to sell. Size that does not fit waits on the book."
            : "This is the book your strategy traded against.")}
      </p>
      {mine.length > 0 && (
        <ul className="space-y-1 px-3 pb-3">
          {mine.map((order) => (
            <li key={order.id} className="border border-dashed border-line px-2 py-1 font-mono text-xs text-gold">
              Waiting to {order.side} {order.qty} at {formatMoney(order.price)}
            </li>
          ))}
        </ul>
      )}
      {interactive && !halted && (
        <details className="border-t border-line px-3 py-2 text-xs text-muted">
          <summary className="cursor-pointer text-ink">Leave a resting order</summary>
          <p className="mt-2 leading-relaxed">
            A price that does not cross the book waits. It fills later if the quote trades through it.
          </p>
          <input
            value={restText}
            onChange={(event) => setRestText(event.target.value)}
            inputMode="decimal"
            placeholder={book?.bids[0] ? formatMoney(book.bids[0].price) : "price"}
            aria-label="Resting price"
            className="mt-2 w-full border border-line bg-floor px-2 py-1 font-mono text-ink outline-none focus:border-gold"
          />
          <div className="mt-2 flex gap-2">
            <button type="button" className={buttonClass} onClick={() => restAt("buy", book?.bids[0]?.price)}>
              Leave a bid
            </button>
            <button type="button" className={buttonClass} onClick={() => restAt("sell", book?.asks[0]?.price)}>
              Leave an offer
            </button>
          </div>
        </details>
      )}
    </section>
  );
}

function LevelButton({
  side,
  price,
  size,
  width,
  yours,
  disabled,
  onClick,
}: {
  side: "bid" | "ask";
  price: number;
  size: number;
  width: number;
  yours: number;
  disabled: boolean;
  onClick: () => void;
}) {
  const tone = side === "ask" ? "text-ask" : "text-bid";
  const bar = side === "ask" ? "bg-ask/20" : "bg-bid/20";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`relative flex w-full items-center justify-between px-3 py-1 font-mono text-[13px] ${tone} ${disabled ? "" : "hover:bg-raise"}`}
    >
      <span className={`absolute inset-y-0 left-0 ${bar}`} style={{ width: `${width}%` }} />
      <span className="relative">{size}</span>
      <span className="relative">
        {formatMoney(price)}
        {yours > 0 ? <span className="ml-2 text-gold">you {yours}</span> : null}
      </span>
    </button>
  );
}
