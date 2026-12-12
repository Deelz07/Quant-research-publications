import { buttonClass, buttonOnClass } from "../lib/styles.ts";
import { etfLevels } from "./etfLevels.ts";
import { Downloads, Section } from "./TutorialGuide.tsx";

export function EtfGuide({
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
        One fund, three stocks, and a gap between them. You do not need a view on banks or oil. You need the two prices
        to meet.
      </p>
      <Section n="01" title="The four products">
        <p>
          FUND is one share of a basket. One share is a claim on one BANK, one ENERGY, and one TECH. Those three also
          trade on their own. The basket’s value is called NAV, and here it is just the three mids added together.
        </p>
        <p>
          Premium is the fund’s mid minus NAV. A negative premium means the fund is cheap relative to the stocks. A
          positive premium means the fund is rich. The lower chart on the desk is that number.
        </p>
      </Section>
      <Section n="02" title="One number">
        <p>Take the mids as 40, 30, and 50. NAV is 40 + 30 + 50 = 120. Suppose the fund’s mid is 119.40.</p>
        <dl className="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4">
          <Stat k="BANK" v="40.00" />
          <Stat k="ENERGY" v="30.00" />
          <Stat k="TECH" v="50.00" />
          <Stat k="FUND mid" v="119.40" />
        </dl>
        <p>
          Premium is 119.40 − 120 = −0.60. The fund is 0.60 cheap. 119.40 is the mid, the line on the chart. The offer
          you click sits half a spread above it.
        </p>
        <p>
          Each book is 0.10 wide, so trading costs about 0.05 per name. Buy the fund at 119.45. Sell the stocks at
          39.95, 29.95, and 49.95, which brings in 119.85. You pay 119.45 and keep 0.40. The other 0.20 of the 0.60 gap
          was the spread: 0.05, four times.
        </p>
      </Section>
      <Section n="03" title="The hedge">
        <p>
          Long 4 FUND means you are long 4 of each stock, whether you meant to be or not. Selling 4 BANK, 4 ENERGY, and
          4 TECH cancels that. The gold line under the banner writes the ticket: “Long 4 FUND. To be flat the basket,
          sell 4 BANK, 4 ENERGY, and 4 TECH.” It does not send the order. You still click.
        </p>
        <p>
          The position limit is 20 shares in each name, long or short. That is what stops the trade from being free
          money in unlimited size.
        </p>
      </Section>
      <Section n="04" title="When the gap is too small">
        <p>
          Crossing all four books costs about 0.20. A fund that is only 0.10 cheap is not a trade: you would pay more
          in spread than the gap is worth. Wait until the banner says the gap is wide enough. Across the six rounds the
          premium opens and shuts. A round inside 0.20 is a round to wait.
        </p>
      </Section>
      <Section n="05" title="The desk, then the code">
        <p>
          The click game is six books, 30 seconds each. The training set and the test set are different sixes. Your score
          is the profit after the sixth round. The Code tab is the long tape: thousands of ticks, the same rules, no
          clock.
        </p>
        <p>
          The trade tab is eight levels. Each one adds a bar, and the test day is the tick. You can finish the week
          without the Code tab. The template buys the fund when it is at least 0.50 cheap and
          sells one of each stock with it. It does the opposite when the fund is 0.50 rich. The number to change is
          0.50. A smaller number trades more often and pays away more of the spread. The desk still enforces the limit
          of 20, even if the code asks for more.
        </p>
      </Section>
      <Section n="06" title="Eight levels">
        <p>Work from the top. Train is practice. Clearing the test day ticks the level.</p>
        <ol className="space-y-2">
          {etfLevels.map((level) => (
            <li key={level.id}>
              <span className="font-mono text-gold">
                {level.id} {level.name}.
              </span>{" "}
              {level.skill}
            </li>
          ))}
        </ol>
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

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="bg-panel px-3 py-2">
      <dt className="text-[11px] uppercase tracking-[0.14em] text-muted">{k}</dt>
      <dd className="mt-1 font-mono text-lg">{v}</dd>
    </div>
  );
}
