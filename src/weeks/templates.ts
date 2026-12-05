export const tutorialTemplate = `class Trader:
    def run(self, state):
        # NOTE has a fair value of 10,000.
        # Buy when the offer is below fair value. Sell when the bid is above it.
        # EDGE is how far through 10,000 you wait. Change this number.
        # 0 trades any quote through fair value. 2 waits for a 2.00 gap.
        EDGE = 0
        LIMIT = 10

        symbol = "NOTE"
        orders = []
        position = state.position[symbol]
        ask = state.best_ask[symbol]
        bid = state.best_bid[symbol]

        if ask < 10000 - EDGE and position < LIMIT:
            orders.append({"symbol": symbol, "side": "buy", "qty": 1})
        elif bid > 10000 + EDGE and position > -LIMIT:
            orders.append({"symbol": symbol, "side": "sell", "qty": 1})
        return orders
`;

export const etfTemplate = `class Trader:
    def run(self, state):
        # FUND should be worth BANK + ENERGY + TECH. That sum is state.nav.
        # state.premium is the fund mid minus that sum.
        # Negative means the fund is cheap: buy the fund, sell the three stocks.
        # Crossing all four books costs about 0.20, so 0.50 leaves some room.
        # Change EDGE. A smaller number trades more often and pays more spread.
        EDGE = 0.50
        LIMIT = 20
        orders = []

        if state.premium < -EDGE and state.position["FUND"] < LIMIT:
            orders.append({"symbol": "FUND", "side": "buy", "qty": 1})
            # Hedge: one stock sold for each fund share bought.
            for name in ("BANK", "ENERGY", "TECH"):
                if state.position[name] > -LIMIT:
                    orders.append({"symbol": name, "side": "sell", "qty": 1})
        elif state.premium > EDGE and state.position["FUND"] > -LIMIT:
            orders.append({"symbol": "FUND", "side": "sell", "qty": 1})
            for name in ("BANK", "ENERGY", "TECH"):
                if state.position[name] < LIMIT:
                    orders.append({"symbol": name, "side": "buy", "qty": 1})
        return orders
`;

export function templateFor(weekId: string): string {
  if (weekId === "etf") return etfTemplate;
  return tutorialTemplate;
}
