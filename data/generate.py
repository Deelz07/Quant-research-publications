#!/usr/bin/env python3
"""Write the Floor tapes. Prices in the CSV are dollars; the book is built in cents.

The long train and test tapes are for the Code tab. The manual files are six frozen
rounds for the click game. Train and test use different seeds and the same rules.
The test day is an honor-system holdout: build the rule on train, then grade on test.
"""

from __future__ import annotations

import csv
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "public" / "data"
HEADER = [
    "timestamp",
    "symbol",
    "bid_px_1",
    "bid_sz_1",
    "bid_px_2",
    "bid_sz_2",
    "bid_px_3",
    "bid_sz_3",
    "ask_px_1",
    "ask_sz_1",
    "ask_px_2",
    "ask_sz_2",
    "ask_px_3",
    "ask_sz_3",
    "mid",
]


def dollars(cents: int) -> str:
    sign = "-" if cents < 0 else ""
    cents = abs(cents)
    return f"{sign}{cents // 100}.{cents % 100:02d}"


def book(mid: int, half: int, gap: int, sizes: list[int]) -> list[int]:
    prices = [
        mid - half,
        mid - half - gap,
        mid - half - 2 * gap,
        mid + half,
        mid + half + gap,
        mid + half + 2 * gap,
    ]
    return prices


def row(timestamp: int, symbol: str, mid: int, half: int, gap: int, sizes: list[int]) -> list[object]:
    prices = book(mid, half, gap, sizes)
    cells: list[object] = [timestamp, symbol]
    for index, price in enumerate(prices):
        cells.extend([dollars(price), sizes[index]])
    cells.append(dollars(mid))
    return cells


def sizes(rng: random.Random) -> list[int]:
    return [rng.randint(8, 16) for _ in range(6)]


def write(path: Path, rows: list[list[object]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(HEADER)
        writer.writerows(rows)


def tutorial(seed: int, count: int, path: Path) -> None:
    rng = random.Random(seed)
    fair = 1_000_000
    rows: list[list[object]] = []
    cheap = 0
    rich = 0
    for step in range(count):
        timestamp = step + 1
        roll = rng.random()
        if roll < 0.16:
            ask = fair - rng.choice([200, 400, 600])
            bid = ask - rng.choice([600, 800, 1000])
            mid = (bid + ask) // 2
            cheap += 1
        elif roll < 0.32:
            bid = fair + rng.choice([200, 400, 600])
            ask = bid + rng.choice([600, 800, 1000])
            mid = (bid + ask) // 2
            rich += 1
        else:
            mid = fair
        # Calm books are 8.00 wide. Opportunity books keep that width.
        if roll < 0.32:
            half = (ask - bid) // 2
            mid = bid + half
        else:
            half = 400
        quote_sizes = sizes(rng)
        # Rebuild from the mid so the published mid matches (bid + ask) / 2.
        rows.append(row(timestamp, "NOTE", mid, half, 100, quote_sizes))
    if cheap < count * 0.1 or rich < count * 0.1:
        raise SystemExit(f"tutorial tape {path} does not have enough fair-value trades")
    write(path, rows)
    print(f"{path.relative_to(ROOT.parent.parent)}  ticks={count}  cheap={cheap}  rich={rich}")


def etf(seed: int, count: int, path: Path) -> None:
    rng = random.Random(seed)
    anchors = {"BANK": 4000, "ENERGY": 3000, "TECH": 5000}
    prices = dict(anchors)
    dislocation = 0.0
    hold = 25
    rows: list[list[object]] = []
    wide = 0
    tradable = 0
    for step in range(count):
        timestamp = step + 1
        for name in prices:
            prices[name] += int(round(rng.gauss(0, 3)))
            prices[name] += int(round((anchors[name] - prices[name]) * 0.03))
            prices[name] = max(2000, min(8000, prices[name]))
        if hold <= 0:
            if rng.random() < 0.45:
                dislocation = 0.0
                hold = rng.randint(40, 90)
            else:
                dislocation = rng.choice([-1.0, 1.0]) * rng.uniform(55, 100)
                hold = rng.randint(80, 150)
        else:
            hold -= 1
            dislocation *= 0.993
        premium = int(round(dislocation + rng.gauss(0, 3)))
        premium = max(-150, min(150, premium))
        nav = prices["BANK"] + prices["ENERGY"] + prices["TECH"]
        fund = nav + premium
        if abs(premium) > 20:
            wide += 1
        if abs(premium) >= 45:
            tradable += 1
        for name, mid in prices.items():
            rows.append(row(timestamp, name, mid, 5, 5, sizes(rng)))
        rows.append(row(timestamp, "FUND", fund, 5, 5, sizes(rng)))
    if wide < count * 0.2 or tradable < count * 0.08:
        raise SystemExit(
            f"etf tape {path} is too quiet (wide={wide / count:.2f}, tradable={tradable / count:.2f})"
        )
    write(path, rows)
    print(
        f"{path.relative_to(ROOT.parent.parent)}  ticks={count}  "
        f"|premium|>0.20={wide / count:.0%}  |premium|>=0.45={tradable / count:.0%}"
    )


def manual_tutorial(path: Path, mids: list[int]) -> None:
    """Six frozen books. Each one is a round in the click game, not a fast tape."""
    fair = 1_000_000
    rows: list[list[object]] = []
    depth = [20, 16, 12, 20, 16, 12]
    for index, mid in enumerate(mids, start=1):
        rows.append(row(index, "NOTE", mid, 400, 100, depth))
    if len(mids) != 6:
        raise SystemExit(f"{path} needs 6 rounds")
    # A round is only useful if someone can tell it from fair value.
    offs = [mid - fair for mid in mids]
    if not any(offset <= -400 for offset in offs) or not any(offset >= 400 for offset in offs):
        raise SystemExit(f"{path} has no cheap offer and no rich bid")
    write(path, rows)
    print(f"{path.relative_to(ROOT.parent.parent)}  rounds=6")


def manual_etf(path: Path, fund_mids: list[int]) -> None:
    """Six frozen baskets. Stocks stay put so the only change is the fund premium."""
    if len(fund_mids) != 6:
        raise SystemExit(f"{path} needs 6 rounds")
    stocks = {"BANK": 4000, "ENERGY": 3000, "TECH": 5000}
    nav = sum(stocks.values())
    rows: list[list[object]] = []
    depth = [20, 16, 12, 20, 16, 12]
    wide = 0
    for index, fund in enumerate(fund_mids, start=1):
        for name, mid in stocks.items():
            rows.append(row(index, name, mid, 5, 5, depth))
        rows.append(row(index, "FUND", fund, 5, 5, depth))
        if abs(fund - nav) >= 45:
            wide += 1
    if wide < 2:
        raise SystemExit(f"{path} does not open the premium wide enough to trade")
    write(path, rows)
    print(f"{path.relative_to(ROOT.parent.parent)}  rounds=6  wide={wide}")


def main() -> None:
    tutorial(7, 2000, ROOT / "tutorial" / "train.csv")
    tutorial(8, 2000, ROOT / "tutorial" / "test.csv")
    etf(11, 3000, ROOT / "etf" / "train.csv")
    etf(29, 3000, ROOT / "etf" / "test.csv")
    # Click game: calm, cheap, back to fair, rich, cheap again, fair.
    manual_tutorial(
        ROOT / "tutorial" / "manual-train.csv",
        [1_000_000, 999_200, 1_000_000, 1_000_800, 999_000, 1_000_000],
    )
    # Different order, so the test rounds are not the training rounds.
    manual_tutorial(
        ROOT / "tutorial" / "manual-test.csv",
        [1_000_600, 1_000_000, 999_400, 1_000_000, 1_001_000, 1_000_000],
    )
    # Premiums in cents versus NAV 120.00: -0.10, -0.80, 0, +0.80, +0.10, 0.
    manual_etf(
        ROOT / "etf" / "manual-train.csv",
        [11_990, 11_920, 12_000, 12_080, 12_010, 12_000],
    )
    # Test opens the other way: small rich, wide rich, shut, wide cheap, small cheap, shut.
    manual_etf(
        ROOT / "etf" / "manual-test.csv",
        [12_015, 12_090, 12_000, 11_930, 11_992, 12_000],
    )


if __name__ == "__main__":
    main()
