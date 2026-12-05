import { formatMoney } from "../lib/format.ts";
import type { Book } from "./types.ts";

export function tutorialBanner(book: Book | undefined, fair: number): string {
  const ask = book?.asks[0]?.price;
  const bid = book?.bids[0]?.price;
  if (ask !== undefined && ask < fair) {
    return `The offer is ${formatMoney(ask)}, below fair value ${formatMoney(fair)}. Buying here is the trade.`;
  }
  if (bid !== undefined && bid > fair) {
    return `The bid is ${formatMoney(bid)}, above fair value ${formatMoney(fair)}. Selling here is the trade.`;
  }
  return `The book sits around ${formatMoney(fair)}. Wait until someone quotes through fair value.`;
}

export function etfBanner(fund: string, premium: number, crossing: number): string {
  const gap = Math.abs(premium);
  if (premium <= -crossing) {
    return `${fund} is ${formatMoney(gap)} cheap versus the stocks. Buying ${fund} and selling the stocks is the arb.`;
  }
  if (premium >= crossing) {
    return `${fund} is ${formatMoney(gap)} rich versus the stocks. Selling ${fund} and buying the stocks is the arb.`;
  }
  if (premium < 0) {
    return `${fund} is ${formatMoney(gap)} cheap, which is less than the ${formatMoney(crossing)} it costs to cross all four books.`;
  }
  if (premium > 0) {
    return `${fund} is ${formatMoney(gap)} rich, which is less than the ${formatMoney(crossing)} it costs to cross all four books.`;
  }
  return `${fund} matches the basket. There is no gap to trade.`;
}
