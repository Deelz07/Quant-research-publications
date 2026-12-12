import { fundPremium } from "../sim/market.ts";
import { midPrice } from "../sim/match.ts";
import { replayTo } from "../sim/replay.ts";
import type { Fill, Order, Tick } from "../sim/types.ts";

/**
 * Click-game levels for the ETF week. Prices here are cents.
 * Crossing four books costs 20. A gap under that is a pass.
 * 45 is enough to trade at the touch. 60 is where the next price still pays.
 */

const SYMBOLS = ["FUND", "BANK", "ENERGY", "TECH"] as const;
const LEGS = ["BANK", "ENERGY", "TECH"] as const;
const LIMITS = { FUND: 20, BANK: 20, ENERGY: 20, TECH: 20 };
const NOISE = 20;
const WIDE = 45;
const BIG = 60;
const TOUCH = 8;

const SHARED_TRAIN = "/data/etf/manual-train.csv";
const SHARED_TEST = "/data/etf/manual-test.csv";

export interface Halt {
  /** 0-based round index. */
  round: number;
  symbol: string;
}

export interface EtfLevel {
  id: string;
  name: string;
  skill: string;
  blurb: string;
  /** 0 means the book stays until you press Next. */
  seconds: number;
  /** Ticks per round. Level 7 has two: the quote, then the faded quote. */
  phases: number;
  showBanner: boolean;
  showHedge: boolean;
  haltTrain: Halt | null;
  haltTest: Halt | null;
  trainUrl: string;
  testUrl: string;
}

export const etfLevels: EtfLevel[] = [
  {
    id: "1",
    name: "Side",
    skill: "Buy a cheap fund, sell a rich one.",
    blurb: "The banner names the trade. Buy the fund when it is cheap, sell it when it is rich. No clock.",
    seconds: 0,
    phases: 1,
    showBanner: true,
    showHedge: true,
    haltTrain: null,
    haltTest: null,
    trainUrl: SHARED_TRAIN,
    testUrl: SHARED_TEST,
  },
  {
    id: "2",
    name: "Skip",
    skill: "Pass when the gap is smaller than the spread.",
    blurb: "A gap under 0.20 does not pay the four spreads. Leave those rounds alone.",
    seconds: 30,
    phases: 1,
    showBanner: true,
    showHedge: true,
    haltTrain: null,
    haltTest: null,
    trainUrl: SHARED_TRAIN,
    testUrl: SHARED_TEST,
  },
  {
    id: "3",
    name: "Hedge",
    skill: "End every round flat to the basket.",
    blurb: "Long the fund is long each stock. End every round with the basket flat. The gold line writes the ticket.",
    seconds: 30,
    phases: 1,
    showBanner: true,
    showHedge: true,
    haltTrain: null,
    haltTest: null,
    trainUrl: SHARED_TRAIN,
    testUrl: SHARED_TEST,
  },
  {
    id: "4",
    name: "The mark",
    skill: "Hold the hedge until the gap shuts.",
    blurb: "A right hedge marks about −0.20 at the click. Hold it until the gap shuts. Scratching locks in the spread.",
    seconds: 30,
    phases: 1,
    showBanner: true,
    showHedge: true,
    haltTrain: null,
    haltTest: null,
    trainUrl: SHARED_TRAIN,
    testUrl: SHARED_TEST,
  },
  {
    id: "5",
    name: "Size",
    skill: "Do not walk a small gap. Do take size on a wide one.",
    blurb: "The touch is 8. The next price is 0.10 worse on each name. Do not walk a 0.45 gap. Take more than 8 when the gap is 0.80.",
    seconds: 30,
    phases: 1,
    showBanner: true,
    showHedge: true,
    haltTrain: null,
    haltTest: null,
    trainUrl: "/data/etf/level-5-train.csv",
    testUrl: "/data/etf/level-5-test.csv",
  },
  {
    id: "6",
    name: "A moving stock",
    skill: "The hedge is the trade.",
    blurb: "TECH moves. An unhedged fund is a bet on that stock. End hedged and in profit.",
    seconds: 30,
    phases: 1,
    showBanner: true,
    showHedge: true,
    haltTrain: null,
    haltTest: null,
    trainUrl: "/data/etf/level-6-train.csv",
    testUrl: "/data/etf/level-6-test.csv",
  },
  {
    id: "7",
    name: "Fade",
    skill: "Finish all four legs before the quote leaves.",
    blurb: "15 seconds. The fund's good price shrinks, then steps 0.10 against you. Finish the package before the round ends.",
    seconds: 15,
    phases: 2,
    showBanner: true,
    showHedge: true,
    haltTrain: null,
    haltTest: null,
    trainUrl: "/data/etf/level-7-train.csv",
    testUrl: "/data/etf/level-7-test.csv",
  },
  {
    id: "8",
    name: "Helpers off",
    skill: "The whole day, with the hints hidden.",
    blurb: "No banner and no hedge line. 20 seconds. One round a stock is halted: skip it. The tick is the test day.",
    seconds: 20,
    phases: 1,
    showBanner: false,
    showHedge: false,
    haltTrain: { round: 1, symbol: "TECH" },
    haltTest: { round: 3, symbol: "ENERGY" },
    trainUrl: "/data/etf/level-8-train.csv",
    testUrl: "/data/etf/level-8-test.csv",
  },
];

export function etfLevelById(id: string | undefined): EtfLevel {
  return etfLevels.find((level) => level.id === id) ?? etfLevels[0];
}

export interface Grade {
  passed: boolean;
  lines: string[];
  /** One unhedged fund share, held from the first wide round to the close. */
  fundOnlyCents: number | null;
  pnlCents: number;
}

interface BuiltRound {
  index: number;
  premium: number;
  start: Record<string, number>;
  end: Record<string, number>;
  fills: Fill[];
  pnl: number;
  halted: boolean;
  haltSymbol: string | null;
  fundBid: number;
  fundAsk: number;
  fundMid: number;
}

export function basketResidual(positions: Readonly<Record<string, number>>): number {
  const fund = positions.FUND ?? 0;
  let worst = 0;
  for (const leg of LEGS) worst = Math.max(worst, Math.abs(fund + (positions[leg] ?? 0)));
  return worst;
}

function fundFills(round: BuiltRound): Fill[] {
  return round.fills.filter((fill) => fill.symbol === "FUND");
}

function netFund(round: BuiltRound): number {
  let net = 0;
  for (const fill of fundFills(round)) net += fill.side === "buy" ? fill.qty : -fill.qty;
  return net;
}

function scratched(round: BuiltRound): boolean {
  return fundFills(round).length > 0 && netFund(round) === 0;
}

function wrongWay(round: BuiltRound): boolean {
  const net = netFund(round);
  if (net === 0 || round.premium === 0) return false;
  return (round.premium < 0 && net < 0) || (round.premium > 0 && net > 0);
}

function buildRounds(
  level: EtfLevel,
  which: "train" | "test",
  tape: readonly Tick[],
  orders: readonly (readonly Order[])[],
): BuiltRound[] {
  const halt = which === "train" ? level.haltTrain : level.haltTest;
  const count = Math.floor(tape.length / level.phases);
  const rounds: BuiltRound[] = [];
  let start: Record<string, number> = { FUND: 0, BANK: 0, ENERGY: 0, TECH: 0 };
  for (let index = 0; index < count; index += 1) {
    const open = tape[index * level.phases];
    const close = tape[index * level.phases + level.phases - 1];
    const view = replayTo(tape, orders, SYMBOLS, LIMITS, index * level.phases + level.phases - 1);
    const fund = open?.books.FUND;
    const premium = open ? fundPremium(open, "FUND", LEGS) : null;
    if (!open || !close || !fund || premium === null || fund.bids.length === 0 || fund.asks.length === 0) continue;
    const fills = view.frame.fills.filter(
      (fill) => fill.timestamp >= open.timestamp && fill.timestamp <= close.timestamp,
    );
    rounds.push({
      index: index + 1,
      premium,
      start: { ...start },
      end: { ...view.frame.positions },
      fills,
      pnl: view.frame.pnl,
      halted: halt?.round === index,
      haltSymbol: halt?.round === index ? halt.symbol : null,
      fundBid: fund.bids[0].price,
      fundAsk: fund.asks[0].price,
      fundMid: midPrice(close.books.FUND),
    });
    start = { ...view.frame.positions };
  }
  return rounds;
}

/** What one unhedged fund share would mark, so level 6 can show the path you did not take. */
export function fundOnlyCents(rounds: readonly BuiltRound[]): number | null {
  const entry = rounds.find((round) => Math.abs(round.premium) >= WIDE && !round.halted);
  const last = rounds[rounds.length - 1];
  if (!entry || !last) return null;
  if (entry.premium < 0) return last.fundMid - entry.fundAsk;
  if (entry.premium > 0) return entry.fundBid - last.fundMid;
  return null;
}

function sideLine(round: BuiltRound): string {
  return round.premium < 0 ? "Buy the fund." : "Sell the fund.";
}

export function gradeTape(
  level: EtfLevel,
  which: "train" | "test",
  tape: readonly Tick[],
  orders: readonly (readonly Order[])[],
): Grade {
  const rounds = buildRounds(level, which, tape, orders);
  const naked = fundOnlyCents(rounds);
  const pnl = rounds[rounds.length - 1]?.pnl ?? 0;
  if (rounds.length === 0) {
    return { passed: false, lines: ["The day did not load."], fundOnlyCents: null, pnlCents: 0 };
  }

  const lines: string[] = [];
  const say = (line: string) => {
    if (!lines.includes(line)) lines.push(line);
  };
  const id = Number(level.id);
  const mustTrade = id === 1 || id === 2 || id === 3 || id === 4 || id === 6;

  for (const round of rounds) {
    if (round.halted) {
      if (round.fills.length > 0) say(`Round ${round.index}: ${round.haltSymbol} is halted. Skip the round.`);
    } else if (id >= 2 && Math.abs(round.premium) < NOISE && round.fills.length > 0) {
      say(`Round ${round.index}: the gap is under 0.20. No trade.`);
    }
    if (!round.halted && wrongWay(round)) say(`Round ${round.index}: that fund trade is the wrong way.`);
    if (id >= 3 && basketResidual(round.end) !== 0) say(`Round ${round.index}: the basket is not flat.`);
    if (mustTrade && !round.halted && Math.abs(round.premium) >= WIDE && netFund(round) === 0) {
      say(
        scratched(round)
          ? `Round ${round.index}: you bought and sold the fund in the same round.`
          : `Round ${round.index}: the gap is wide. ${sideLine(round)}`,
      );
    }
  }

  if (id === 4) {
    const entry = rounds.find((round) => Math.abs(round.premium) >= WIDE);
    const shut = entry && rounds.find((round) => round.index > entry.index && Math.abs(round.premium) <= 5);
    if (entry && scratched(entry)) say(`Round ${entry.index}: you scratched the package before the gap shut.`);
    if (entry && shut && (entry.end.FUND ?? 0) !== 0 && (entry.end.FUND ?? 0) !== (shut.end.FUND ?? 0)) {
      say(`Round ${shut.index}: hold the hedge until the gap shuts.`);
    }
  }

  if (id === 5) {
    for (const round of rounds) {
      const abs = Math.abs(round.premium);
      if (abs < WIDE) continue;
      const qty = fundFills(round).reduce((sum, fill) => sum + fill.qty, 0);
      const touch = round.premium < 0 ? round.fundAsk : round.fundBid;
      const walked = fundFills(round).some((fill) => fill.price !== touch);
      if (abs < BIG) {
        if (qty === 0) say(`Round ${round.index}: there is a trade at the touch.`);
        else if (walked || qty > TOUCH) say(`Round ${round.index}: do not walk past the touch on this gap.`);
      } else if (qty <= TOUCH) {
        say(`Round ${round.index}: take more than ${TOUCH} when the gap is this wide.`);
      }
    }
  }

  if (id === 6) {
    if (pnl <= 0) say("End the day in profit. An unhedged fund loses on this tape.");
    if (naked !== null && naked >= 0) say("This tape does not punish an unhedged fund.");
  }

  if (id === 7) {
    let done = 0;
    for (const round of rounds) {
      if (round.halted || Math.abs(round.premium) < WIDE) continue;
      const moved = (round.end.FUND ?? 0) !== (round.start.FUND ?? 0);
      const flat = basketResidual(round.end) === 0;
      if (moved && flat && !wrongWay(round) && netFund(round) !== 0) done += 1;
    }
    if (done < 4) say(`Finish the package on at least 4 wide rounds. You finished ${done}.`);
  }

  if (id === 8) {
    for (const round of rounds) {
      if (round.halted || Math.abs(round.premium) < WIDE) continue;
      if (netFund(round) === 0) {
        say(`Round ${round.index}: ${round.premium < 0 ? "Buy the fund and hedge it." : "Sell the fund and hedge it."}`);
      }
    }
    if (pnl <= 0) say("End the day in profit.");
  }

  return {
    passed: lines.length === 0,
    lines: lines.length === 0 ? ["Cleared."] : lines,
    fundOnlyCents: naked,
    pnlCents: pnl,
  };
}
