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


def click_rounds(path: Path, specs: list[dict[str, int]], fade: bool = False) -> None:
    """Six (or twelve, if the quote fades) frozen books for one ETF level.

    Each spec is premium in cents, plus optional tech, half, gap, and a first size.
    Stocks other than TECH stay at 40 and 30 so a TECH path is the only drift.
    """
    if len(specs) != 6:
        raise SystemExit(f"{path} needs 6 rounds")
    rows: list[list[object]] = []
    timestamp = 1
    for spec in specs:
        bank = spec.get("bank", 4000)
        energy = spec.get("energy", 3000)
        tech = spec.get("tech", 5000)
        premium = spec["premium"]
        half = spec.get("half", 5)
        gap = spec.get("gap", 5)
        touch = spec.get("touch", 20)
        depth = [touch, max(touch, 12), max(touch, 8), touch, max(touch, 12), max(touch, 8)]
        nav = bank + energy + tech
        fund = nav + premium

        def emit(fund_mid: int, fund_depth: list[int], stamp: int) -> None:
            for name, mid in (("BANK", bank), ("ENERGY", energy), ("TECH", tech)):
                rows.append(row(stamp, name, mid, half, gap, depth))
            rows.append(row(stamp, "FUND", fund_mid, half, gap, fund_depth))

        emit(fund, depth, timestamp)
        timestamp += 1
        if fade:
            # The side you want gets 0.10 worse and the touch shrinks to 4.
            nudged = fund + 10 if premium < 0 else fund - 10 if premium > 0 else fund
            faded = [4, depth[1], depth[2], 4, depth[4], depth[5]]
            emit(nudged, faded, timestamp)
            timestamp += 1
    write(path, rows)
    print(f"{path.relative_to(ROOT.parent.parent)}  rounds=6  fade={fade}")


def assert_moving_stock(specs: list[dict[str, int]], label: str) -> None:
    """A hedged share must finish up, and a fund-only share must finish down."""
    entry = next(spec for spec in specs if abs(spec["premium"]) >= 45)
    last = specs[-1]

    def nav(spec: dict[str, int]) -> int:
        return spec.get("bank", 4000) + spec.get("energy", 3000) + spec.get("tech", 5000)

    entry_mid = nav(entry) + entry["premium"]
    last_mid = nav(last) + last["premium"]
    if entry["premium"] < 0:
        hedged = -entry["premium"] - 20 + last["premium"]
        naked = last_mid - (entry_mid + 5)
    else:
        hedged = entry["premium"] - 20 - last["premium"]
        naked = (entry_mid - 5) - last_mid
    if hedged <= 0 or naked >= 0:
        raise SystemExit(f"{label} teaches the wrong lesson (hedged={hedged}, naked={naked})")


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
    # Levels 1–4 reuse the manuals above. Later levels need their own books.
    # Level 5: touch is 8 and the next price is 0.10 worse, so a 0.45 gap dies on the second lot.
    level5 = {"half": 5, "gap": 10, "touch": 8}
    click_rounds(
        ROOT / "etf" / "level-5-train.csv",
        [
            {**level5, "premium": -10},
            {**level5, "premium": -45},
            {**level5, "premium": 0},
            {**level5, "premium": 80},
            {**level5, "premium": 10},
            {**level5, "premium": 0},
        ],
    )
    click_rounds(
        ROOT / "etf" / "level-5-test.csv",
        [
            {**level5, "premium": 10},
            {**level5, "premium": 45},
            {**level5, "premium": 0},
            {**level5, "premium": -80},
            {**level5, "premium": -15},
            {**level5, "premium": 0},
        ],
    )
    # Level 6: TECH walks far enough that an unhedged fund loses and a hedge wins.
    level6_train = [
        {"premium": -10, "tech": 5000},
        {"premium": -80, "tech": 4970},
        {"premium": 0, "tech": 4900},
        {"premium": 15, "tech": 4850},
        {"premium": 10, "tech": 4820},
        {"premium": 0, "tech": 4800},
    ]
    level6_test = [
        {"premium": 10, "tech": 5000},
        {"premium": 80, "tech": 5030},
        {"premium": 0, "tech": 5100},
        {"premium": -15, "tech": 5150},
        {"premium": -10, "tech": 5180},
        {"premium": 0, "tech": 5200},
    ]
    assert_moving_stock(level6_train, "level 6 train")
    assert_moving_stock(level6_test, "level 6 test")
    click_rounds(ROOT / "etf" / "level-6-train.csv", level6_train)
    click_rounds(ROOT / "etf" / "level-6-test.csv", level6_test)
    # Level 7: five wide rounds, then the fund quote fades on the second tick of each round.
    click_rounds(
        ROOT / "etf" / "level-7-train.csv",
        [
            {"premium": -80},
            {"premium": -10},
            {"premium": 70},
            {"premium": -60},
            {"premium": 90},
            {"premium": 75},
        ],
        fade=True,
    )
    click_rounds(
        ROOT / "etf" / "level-7-test.csv",
        [
            {"premium": 85},
            {"premium": 12},
            {"premium": -70},
            {"premium": 65},
            {"premium": -90},
            {"premium": -80},
        ],
        fade=True,
    )
    # Level 8: one juicy round is a trap because a stock will be halted in the app.
    click_rounds(
        ROOT / "etf" / "level-8-train.csv",
        [
            {"premium": -80},
            {"premium": 75},
            {"premium": 0},
            {"premium": 80},
            {"premium": -10},
            {"premium": 0},
        ],
    )
    click_rounds(
        ROOT / "etf" / "level-8-test.csv",
        [
            {"premium": 80},
            {"premium": 10},
            {"premium": 0},
            {"premium": -75},
            {"premium": -80},
            {"premium": 0},
        ],
    )


if __name__ == "__main__":
    main()
