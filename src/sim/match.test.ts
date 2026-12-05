import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { etfBanner, tutorialBanner } from "./banner.ts";
import { hedgeSentence, hedgeSlip } from "./hedge.ts";
import { applyTick, emptyState, markToMarket, midPrice } from "./match.ts";
import { basketNav, fundPremium, maxDrawdown } from "./market.ts";
import { ordersFromJson } from "./orders.ts";
import { parseTape } from "./parse.ts";
import { replayTo } from "./replay.ts";
import { studentState } from "./studentState.ts";
import type { Book, Order, Tick } from "./types.ts";

function book(bid: number, ask: number, sizes: number[] = [10, 10, 10]): Book {
  return {
    bids: [
      { price: bid, size: sizes[0] },
      { price: bid - 5, size: sizes[1] },
      { price: bid - 10, size: sizes[2] },
    ],
    asks: [
      { price: ask, size: sizes[0] },
      { price: ask + 5, size: sizes[1] },
      { price: ask + 10, size: sizes[2] },
    ],
  };
}

function tick(timestamp: number, books: Record<string, Book>): Tick {
  return { timestamp, books };
}

const limits = { NOTE: 10, FUND: 20, BANK: 20, ENERGY: 20, TECH: 20 };

describe("matcher", () => {
  it("buys at the offer and walks deeper levels", () => {
    const state = emptyState(["NOTE"]);
    const quote = book(95, 100, [2, 2, 2]);
    applyTick(state, tick(1, { NOTE: quote }), [{ symbol: "NOTE", side: "buy", qty: 5 }], limits);
    expect(state.positions.NOTE).toBe(5);
    expect(state.cash).toBe(-(2 * 100 + 2 * 105 + 1 * 110));
    expect(state.fills.map((fill) => fill.price)).toEqual([100, 105, 110]);
    expect(quote.asks[0].size).toBe(2);
  });

  it("stops a buy at the limit price", () => {
    const state = emptyState(["NOTE"]);
    applyTick(
      state,
      tick(1, { NOTE: book(95, 100, [2, 2, 2]) }),
      [{ symbol: "NOTE", side: "buy", qty: 10, price: 105 }],
      limits,
    );
    expect(state.positions.NOTE).toBe(4);
    expect(state.fills.map((fill) => fill.price)).toEqual([100, 105]);
    expect(state.resting).toHaveLength(1);
    expect(state.resting[0].qty).toBe(6);
  });

  it("respects the position limit", () => {
    const state = emptyState(["NOTE"]);
    applyTick(
      state,
      tick(1, { NOTE: book(95, 100, [20, 20, 20]) }),
      [{ symbol: "NOTE", side: "buy", qty: 15 }],
      { NOTE: 3 },
    );
    expect(state.positions.NOTE).toBe(3);
    expect(state.cash).toBe(-300);
  });

  it("sells into the bid", () => {
    const state = emptyState(["NOTE"]);
    applyTick(
      state,
      tick(1, { NOTE: book(100, 110, [3, 3, 3]) }),
      [{ symbol: "NOTE", side: "sell", qty: 4 }],
      limits,
    );
    expect(state.positions.NOTE).toBe(-4);
    expect(state.cash).toBe(3 * 100 + 95);
    expect(state.fills.map((fill) => [fill.side, fill.qty, fill.price])).toEqual([
      ["sell", 3, 100],
      ["sell", 1, 95],
    ]);
  });

  it("rests a limit that does not cross, then fills it when the market trades through", () => {
    const state = emptyState(["NOTE"]);
    const order: Order = { symbol: "NOTE", side: "buy", qty: 2, price: 90 };
    applyTick(state, tick(1, { NOTE: book(80, 100) }), [order], limits);
    expect(state.fills).toHaveLength(0);
    expect(state.resting).toHaveLength(1);
    applyTick(state, tick(2, { NOTE: book(70, 90) }), [], limits);
    expect(state.positions.NOTE).toBe(2);
    expect(state.fills[0]).toMatchObject({ timestamp: 2, price: 90, qty: 2 });
    expect(state.resting).toHaveLength(0);
    expect(markToMarket(state, tick(2, { NOTE: book(70, 90) }))).toBe(state.cash + 2 * midPrice(book(70, 90)));
  });

  it("does not fill a resting buy once the position limit is reached", () => {
    const state = emptyState(["NOTE"]);
    state.positions.NOTE = 2;
    state.resting = [{ id: 1, symbol: "NOTE", side: "buy", qty: 2, price: 100, placedAt: 1 }];
    applyTick(state, tick(2, { NOTE: book(90, 100) }), [], { NOTE: 2 });
    expect(state.positions.NOTE).toBe(2);
    expect(state.fills).toHaveLength(0);
    expect(state.resting).toHaveLength(1);
  });

  it("shares displayed size between two orders on the same tick", () => {
    const state = emptyState(["NOTE"]);
    applyTick(
      state,
      tick(1, { NOTE: book(90, 100, [5, 0, 0]) }),
      [
        { symbol: "NOTE", side: "buy", qty: 3 },
        { symbol: "NOTE", side: "buy", qty: 3 },
      ],
      limits,
    );
    expect(state.positions.NOTE).toBe(5);
    expect(state.fills.map((fill) => fill.qty)).toEqual([3, 2]);
  });
});

describe("nav, premium, and hedge", () => {
  const sample = tick(1, {
    BANK: book(3995, 4005),
    ENERGY: book(2995, 3005),
    TECH: book(4995, 5005),
    FUND: book(11935, 11945),
  });

  it("prices the basket and the premium from mids", () => {
    expect(midPrice(sample.books.BANK)).toBe(4000);
    expect(basketNav(sample, ["BANK", "ENERGY", "TECH"])).toBe(12000);
    expect(fundPremium(sample, "FUND", ["BANK", "ENERGY", "TECH"])).toBe(-60);
  });

  it("writes the hedge ticket from the fund position", () => {
    expect(hedgeSlip({ FUND: 4, BANK: 0, ENERGY: 0, TECH: 0 }, "FUND", ["BANK", "ENERGY", "TECH"])).toEqual([
      { symbol: "BANK", side: "sell", qty: 4 },
      { symbol: "ENERGY", side: "sell", qty: 4 },
      { symbol: "TECH", side: "sell", qty: 4 },
    ]);
    expect(hedgeSentence({ FUND: 4, BANK: -2, ENERGY: 0, TECH: 0 }, "FUND", ["BANK", "ENERGY", "TECH"])).toBe(
      "Long 4 FUND. To be flat the basket, sell 2 BANK, 4 ENERGY, and 4 TECH.",
    );
    expect(hedgeSentence({ FUND: 4, BANK: -4, ENERGY: -4, TECH: -4 }, "FUND", ["BANK", "ENERGY", "TECH"])).toBe(
      "Long 4 FUND. The basket is hedged.",
    );
    expect(hedgeSlip({ FUND: -3, BANK: 1, ENERGY: 0, TECH: 0 }, "FUND", ["BANK", "ENERGY", "TECH"])).toEqual([
      { symbol: "BANK", side: "buy", qty: 2 },
      { symbol: "ENERGY", side: "buy", qty: 3 },
      { symbol: "TECH", side: "buy", qty: 3 },
    ]);
  });

  it("describes a tradable premium and one that the spread eats", () => {
    expect(etfBanner("FUND", -60, 20)).toBe(
      "FUND is 0.60 cheap versus the stocks. Buying FUND and selling the stocks is the arb.",
    );
    expect(etfBanner("FUND", 60, 20)).toContain("rich versus the stocks");
    expect(etfBanner("FUND", -10, 20)).toContain("less than the 0.20");
    expect(tutorialBanner(book(9_996_00, 9_998_00), 1_000_000)).toContain("Buying here is the trade");
    expect(tutorialBanner(book(1_000_200, 1_000_800), 1_000_000)).toContain("Selling here is the trade");
  });
});

describe("replay, parse, and student state", () => {
  it("replays a resting fill and reports drawdown", () => {
    const tape = [
      tick(1, { NOTE: book(80, 100) }),
      tick(2, { NOTE: book(70, 90) }),
      tick(3, { NOTE: book(100, 120) }),
    ];
    const orders = [[{ symbol: "NOTE", side: "buy" as const, qty: 1, price: 90 }], [], []];
    const early = replayTo(tape, orders, ["NOTE"], limits, 0);
    expect(early.frame.fills).toHaveLength(0);
    const full = replayTo(tape, orders, ["NOTE"], limits, 2);
    expect(full.frame.fills).toHaveLength(1);
    expect(full.frame.positions.NOTE).toBe(1);
    expect(full.pnls[2]).toBeGreaterThan(full.pnls[1]);
    expect(maxDrawdown([0, 100, 40, 90])).toBe(60);
  });

  it("parses a tape into cents and sorted levels", () => {
    const csv = [
      "timestamp,symbol,bid_px_1,bid_sz_1,bid_px_2,bid_sz_2,bid_px_3,bid_sz_3,ask_px_1,ask_sz_1,ask_px_2,ask_sz_2,ask_px_3,ask_sz_3,mid",
      "1,NOTE,9996.00,10,9995.00,8,9994.00,6,10004.00,10,10005.00,8,10006.00,6,10000.00",
    ].join("\n");
    const tape = parseTape(csv);
    expect(tape).toHaveLength(1);
    expect(tape[0].books.NOTE.bids[0]).toEqual({ price: 999600, size: 10 });
    expect(tape[0].books.NOTE.asks[0].price).toBe(1_000_400);
    expect(midPrice(tape[0].books.NOTE)).toBe(1_000_000);
  });

  it("turns strategy orders into cents and drops junk", () => {
    const orders = ordersFromJson(
      JSON.stringify([
        { symbol: "FUND", side: "buy", qty: 1 },
        { symbol: "BANK", side: "sell", qty: 2, price: 39.95 },
        { symbol: "NOPE", side: "buy", qty: 1 },
        { symbol: "FUND", side: "hold", qty: 1 },
      ]),
      ["FUND", "BANK"],
    );
    expect(orders).toEqual([
      { symbol: "FUND", side: "buy", qty: 1 },
      { symbol: "BANK", side: "sell", qty: 2, price: 3995 },
    ]);
  });

  it("pays the training days with the starter rules", () => {
    const tutorial = parseTape(readFileSync("public/data/tutorial/train.csv", "utf8"));
    const note = emptyState(["NOTE"]);
    for (const tick of tutorial) {
      const book = tick.books.NOTE;
      const orders: Order[] = [];
      if (book.asks[0].price < 1_000_000 && note.positions.NOTE < 10) {
        orders.push({ symbol: "NOTE", side: "buy", qty: 1 });
      } else if (book.bids[0].price > 1_000_000 && note.positions.NOTE > -10) {
        orders.push({ symbol: "NOTE", side: "sell", qty: 1 });
      }
      applyTick(note, tick, orders, { NOTE: 10 });
    }
    expect(markToMarket(note, tutorial[tutorial.length - 1])).toBeGreaterThan(0);

    const etfTape = parseTape(readFileSync("public/data/etf/train.csv", "utf8"));
    const etf = emptyState(["FUND", "BANK", "ENERGY", "TECH"]);
    const legs = ["BANK", "ENERGY", "TECH"] as const;
    const etfLimits = { FUND: 20, BANK: 20, ENERGY: 20, TECH: 20 };
    for (const tick of etfTape) {
      const premium = fundPremium(tick, "FUND", legs) ?? 0;
      const orders: Order[] = [];
      if (premium < -50 && etf.positions.FUND < 20) {
        orders.push({ symbol: "FUND", side: "buy", qty: 1 });
        for (const name of legs) {
          if (etf.positions[name] > -20) orders.push({ symbol: name, side: "sell", qty: 1 });
        }
      } else if (premium > 50 && etf.positions.FUND > -20) {
        orders.push({ symbol: "FUND", side: "sell", qty: 1 });
        for (const name of legs) {
          if (etf.positions[name] < 20) orders.push({ symbol: name, side: "buy", qty: 1 });
        }
      }
      applyTick(etf, tick, orders, etfLimits);
    }
    expect(markToMarket(etf, etfTape[etfTape.length - 1])).toBeGreaterThan(0);
  });

  it("gives the click game six rounds with a trade in them", () => {
    const note = parseTape(readFileSync("public/data/tutorial/manual-train.csv", "utf8"));
    const noteTimes = new Set(note.map((row) => row.timestamp));
    expect(noteTimes.size).toBe(6);
    const clicks: Order[][] = [[], [{ symbol: "NOTE", side: "buy", qty: 1 }], [], [{ symbol: "NOTE", side: "sell", qty: 1 }]];
    const played = replayTo(note, clicks, ["NOTE"], { NOTE: 10 }, note.length - 1);
    expect(played.frame.pnl).toBeGreaterThan(0);

    const basket = parseTape(readFileSync("public/data/etf/manual-train.csv", "utf8"));
    expect(basket).toHaveLength(6);
    const cheap = basket.find((row) => row.timestamp === 2);
    expect(cheap && Object.keys(cheap.books)).toHaveLength(4);
    expect(cheap && fundPremium(cheap, "FUND", ["BANK", "ENERGY", "TECH"])).toBeLessThan(-45);
  });

  it("shows the strategy a dollar premium", () => {
    const state = emptyState(["FUND", "BANK", "ENERGY", "TECH"]);
    const quote = tick(4, {
      BANK: book(3995, 4005),
      ENERGY: book(2995, 3005),
      TECH: book(4995, 5005),
      FUND: book(11935, 11945),
    });
    const view = studentState(state, quote, ["FUND", "BANK", "ENERGY", "TECH"], {
      fund: "FUND",
      legs: ["BANK", "ENERGY", "TECH"],
    });
    expect(view.premium).toBeCloseTo(-0.6);
    expect(view.nav).toBeCloseTo(120);
    expect(view.best_ask.FUND).toBeCloseTo(119.45);
    expect(view.position.FUND).toBe(0);
  });
});
