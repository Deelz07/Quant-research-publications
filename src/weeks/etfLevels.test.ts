import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fundPremium } from "../sim/market.ts";
import { parseTape } from "../sim/parse.ts";
import type { Order, Tick } from "../sim/types.ts";
import { etfLevels, gradeTape, type EtfLevel } from "./etfLevels.ts";

const LEGS = ["BANK", "ENERGY", "TECH"] as const;

function loadTape(level: EtfLevel, which: "train" | "test"): Tick[] {
  const url = which === "train" ? level.trainUrl : level.testUrl;
  return parseTape(readFileSync(`public${url}`, "utf8"));
}

/** The trade the bar is asking for: hedge every wide round, skip the rest, and respect a halt. */
function policy(level: EtfLevel, which: "train" | "test", tape: readonly Tick[]): Order[][] {
  const halt = which === "train" ? level.haltTrain : level.haltTest;
  const orders: Order[][] = [];
  let fund = 0;
  const rounds = Math.floor(tape.length / level.phases);
  for (let index = 0; index < rounds; index += 1) {
    if (halt?.round === index) continue;
    const premium = fundPremium(tape[index * level.phases], "FUND", LEGS);
    if (premium === null || Math.abs(premium) < 45) continue;
    const sign = premium < 0 ? 1 : -1;
    const size = level.id === "5" && Math.abs(premium) >= 60 ? 10 : 4;
    const want = sign * size;
    const delta = want - fund;
    if (delta === 0) continue;
    const qty = Math.abs(delta);
    const side = delta > 0 ? "buy" : "sell";
    const hedge = delta > 0 ? "sell" : "buy";
    const batch: Order[] = [{ symbol: "FUND", side, qty }];
    for (const leg of LEGS) batch.push({ symbol: leg, side: hedge, qty });
    orders[index * level.phases] = batch;
    fund = want;
  }
  return orders;
}

describe("ETF levels", () => {
  it.each(etfLevels.map((level) => [level.id, level] as const))(
    "level %s clears on the scripted trade, train and test",
    (id, level) => {
      for (const which of ["train", "test"] as const) {
        const tape = loadTape(level, which);
        const grade = gradeTape(level, which, tape, policy(level, which, tape));
        expect(grade.lines, `${id} ${which}`).toEqual(["Cleared."]);
        expect(grade.passed).toBe(true);
      }
    },
  );

  it("level 6 pays the hedge and loses the naked fund", () => {
    const level = etfLevels[5];
    for (const which of ["train", "test"] as const) {
      const tape = loadTape(level, which);
      const hedged = gradeTape(level, which, tape, policy(level, which, tape));
      expect(hedged.pnlCents).toBeGreaterThan(0);
      expect(hedged.fundOnlyCents).toBeLessThan(0);

      const naked = policy(level, which, tape).map((batch) => batch.filter((order) => order.symbol === "FUND"));
      const grade = gradeTape(level, which, tape, naked);
      expect(grade.passed).toBe(false);
      expect(grade.pnlCents).toBeLessThan(0);
    }
  });

  it("level 2 fails a click on the small gap", () => {
    const level = etfLevels[1];
    const tape = loadTape(level, "train");
    const orders = policy(level, "train", tape);
    orders[0] = [{ symbol: "FUND", side: "buy", qty: 1 }];
    const grade = gradeTape(level, "train", tape, orders);
    expect(grade.passed).toBe(false);
    expect(grade.lines.some((line) => line.includes("under 0.20"))).toBe(true);
  });

  it("level 4 fails a scratch on the cheap round", () => {
    const level = etfLevels[3];
    const tape = loadTape(level, "train");
    const orders = policy(level, "train", tape);
    const entry = orders.findIndex((batch) => batch && batch.length > 0);
    orders[entry] = [
      { symbol: "FUND", side: "buy", qty: 4 },
      { symbol: "BANK", side: "sell", qty: 4 },
      { symbol: "ENERGY", side: "sell", qty: 4 },
      { symbol: "TECH", side: "sell", qty: 4 },
      { symbol: "FUND", side: "sell", qty: 4 },
      { symbol: "BANK", side: "buy", qty: 4 },
      { symbol: "ENERGY", side: "buy", qty: 4 },
      { symbol: "TECH", side: "buy", qty: 4 },
    ];
    const grade = gradeTape(level, "train", tape, orders);
    expect(grade.passed).toBe(false);
    expect(grade.lines.some((line) => line.includes("same round") || line.includes("scratched"))).toBe(true);
  });

  it("level 5 fails a walk through the 0.45 gap", () => {
    const level = etfLevels[4];
    const tape = loadTape(level, "train");
    const orders = policy(level, "train", tape);
    const first = orders.findIndex((batch) => batch && batch.some((order) => order.symbol === "FUND"));
    for (const order of orders[first]) order.qty = 12;
    const grade = gradeTape(level, "train", tape, orders);
    expect(grade.passed).toBe(false);
    expect(grade.lines.some((line) => line.includes("touch"))).toBe(true);
  });

  it("level 7 is two ticks a round and level 8 fails the halted round", () => {
    const fade = etfLevels[6];
    expect(loadTape(fade, "train")).toHaveLength(12);
    const halt = etfLevels[7];
    const tape = loadTape(halt, "train");
    const orders = policy(halt, "train", tape);
    orders[halt.haltTrain!.round] = [
      { symbol: "FUND", side: "sell", qty: 4 },
      { symbol: "BANK", side: "buy", qty: 4 },
      { symbol: "ENERGY", side: "buy", qty: 4 },
    ];
    const grade = gradeTape(halt, "train", tape, orders);
    expect(grade.passed).toBe(false);
    expect(grade.lines.some((line) => line.includes("halted"))).toBe(true);
  });
});
