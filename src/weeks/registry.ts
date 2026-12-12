export interface Product {
  symbol: string;
  name: string;
}

export interface WeekDefinition {
  id: string;
  title: string;
  status: "open" | "locked";
  teaser: string;
  duration: string;
  products: Product[];
  positionLimits: Record<string, number>;
  kind: "single" | "etf";
  fairValue?: Record<string, number>;
  etf?: { fund: string; legs: string[] };
  /** Cost, in cents, of crossing the fund and every stock. */
  crossingCost?: number;
  trainUrl?: string;
  testUrl?: string;
  manualTrainUrl?: string;
  manualTestUrl?: string;
}

export const weeks: WeekDefinition[] = [
  {
    id: "tutorial",
    title: "Tutorial",
    status: "open",
    teaser: "Bid, ask, and a price you already know. Buy below 10,000 and sell above it.",
    duration: "15 minutes",
    products: [{ symbol: "NOTE", name: "A note worth 10,000" }],
    positionLimits: { NOTE: 10 },
    kind: "single",
    fairValue: { NOTE: 1_000_000 },
    trainUrl: "/data/tutorial/train.csv",
    testUrl: "/data/tutorial/test.csv",
    manualTrainUrl: "/data/tutorial/manual-train.csv",
    manualTestUrl: "/data/tutorial/manual-test.csv",
  },
  {
    id: "etf",
    title: "ETF arbitrage",
    status: "open",
    teaser: "Eight levels on a fund and the three stocks inside it. Trade the gap, then hedge it.",
    duration: "One session",
    products: [
      { symbol: "FUND", name: "The basket, in one share" },
      { symbol: "BANK", name: "A stock inside the basket" },
      { symbol: "ENERGY", name: "A stock inside the basket" },
      { symbol: "TECH", name: "A stock inside the basket" },
    ],
    positionLimits: { FUND: 20, BANK: 20, ENERGY: 20, TECH: 20 },
    kind: "etf",
    etf: { fund: "FUND", legs: ["BANK", "ENERGY", "TECH"] },
    crossingCost: 20,
    trainUrl: "/data/etf/train.csv",
    testUrl: "/data/etf/test.csv",
    manualTrainUrl: "/data/etf/manual-train.csv",
    manualTestUrl: "/data/etf/manual-test.csv",
  },
  {
    id: "market-making",
    title: "Market making",
    status: "locked",
    teaser: "Quote a bid and an offer. You earn the spread when both sides trade.",
    duration: "Later",
    products: [],
    positionLimits: {},
    kind: "single",
  },
  {
    id: "pairs",
    title: "Pairs",
    status: "locked",
    teaser: "Two prices that should move together, and the gap that opens when they do not.",
    duration: "Later",
    products: [],
    positionLimits: {},
    kind: "single",
  },
];

export function weekById(id: string | undefined): WeekDefinition | undefined {
  return weeks.find((week) => week.id === id);
}

export function isPlayable(
  week: WeekDefinition,
): week is WeekDefinition & {
  trainUrl: string;
  testUrl: string;
  manualTrainUrl: string;
  manualTestUrl: string;
} {
  return (
    week.status === "open" &&
    Boolean(week.trainUrl) &&
    Boolean(week.testUrl) &&
    Boolean(week.manualTrainUrl) &&
    Boolean(week.manualTestUrl)
  );
}
