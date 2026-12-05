import type { ReactNode } from "react";
import { buttonClass, buttonOnClass } from "../lib/styles.ts";

export function TutorialGuide({
  trainUrl,
  testUrl,
  onTrade,
  onCode,
}: {
  trainUrl: string;
  testUrl: string;
  onTrade: () => void;
  onCode: () => void;
}) {
  return (
    <article className="mx-auto max-w-2xl py-6">
      <p className="text-lg leading-relaxed">
        One product, one fair value. The point of this week is to learn the desk before any strategy.
      </p>
      <Section n="01" title="The quote">
        <p>
          NOTE is worth 10,000. That does not change. What changes is the quote: the bid is the price someone will pay
          you, and the offer is the price someone will sell to you. The gap between them is the spread. The mid is
          halfway between the bid and the offer.
        </p>
        <p>
          A calm quote looks like 9,996 bid and 10,004 offer. The spread is 8.00 and the mid is 10,000. Nothing to do.
        </p>
      </Section>
      <Section n="02" title="The trade">
        <p>
          Buy when the offer is below 10,000. Sell when the bid is above 10,000. You are not guessing where the note
          goes. You are trading against a price you already know.
        </p>
        <p>
          Suppose the offer is 9,996 and the bid is 9,988. Click the offer. You pay 9,996. Later the book comes back to
          a 9,996 bid and a 10,004 offer, and the mid is 10,000 again. The note you bought is now worth 4.00 more than
          you paid. Sell it when the bid is above 10,000 and that difference becomes cash.
        </p>
      </Section>
      <Section n="03" title="Position and profit">
        <p>
          Your position is how many notes you hold. Positive means you own them. Negative means you sold notes you will
          have to buy back. The limit is 10, long or short. The desk refuses anything past that, so the easy trade
          cannot be infinite.
        </p>
        <p>
          Profit is your cash plus your notes marked at the mid. Right after you buy, the mid is often still below
          10,000, so the profit can look worse until the next round. It shows up when the quote returns to fair value.
        </p>
      </Section>
      <Section n="04" title="The desk">
        <p>
          The top line is the mid. The gold dashed line is 10,000. The lower chart is how far the mid sits from fair
          value. Green prices in the ladder are bids. Red prices are offers. Click a red price to buy, a green price to
          sell. The blotter writes the trade in a sentence.
        </p>
        <p>
          The click game is six rounds. Each book stays on the screen for 30 seconds. You click, the blotter writes the
          trade, and then the next book arrives. Your position carries over, so a note you bought cheap can be sold once
          the bid is above 10,000. Train is one set of six. Test is a different six. The long, fast tape is only for the
          Code tab. Your score is the profit after the sixth round.
        </p>
      </Section>
      <Section n="05" title="Code, if you want it">
        <p>
          You can finish this week without the Code tab. Code runs the long tape, thousands of ticks with no clock. The
          template buys below 10,000 and sells above it. The number to change is EDGE. At 0, any quote through fair
          value is a trade. At 2, you wait until the quote is at least 2.00 through.
        </p>
      </Section>
      <div className="mt-8 flex flex-wrap gap-2">
        <button type="button" className={buttonOnClass} onClick={onTrade}>
          Trade this day
        </button>
        <button type="button" className={buttonClass} onClick={onCode}>
          Look at the code
        </button>
      </div>
      <Downloads trainUrl={trainUrl} testUrl={testUrl} />
    </article>
  );
}

export function Section({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="font-display text-[1.7rem] leading-tight">
        <span className="mr-2 text-gold">{n}</span>
        {title}
      </h2>
      <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-ink">{children}</div>
    </section>
  );
}

export function Downloads({ trainUrl, testUrl }: { trainUrl: string; testUrl: string }) {
  return (
    <p className="mt-6 text-sm text-muted">
      <a className="underline decoration-line underline-offset-2 hover:text-ink" href={trainUrl} download>
        Download the training day
      </a>
      <span className="px-2 text-dim">/</span>
      <a className="underline decoration-line underline-offset-2 hover:text-ink" href={testUrl} download>
        Download the test day
      </a>
    </p>
  );
}
