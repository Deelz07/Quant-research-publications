import { applyTick, emptyState } from "../sim/match.ts";
import { ordersFromJson } from "../sim/orders.ts";
import type { RunMessage, WorkerResponse } from "../sim/protocol.ts";
import { studentState } from "../sim/studentState.ts";

const PYODIDE_URL = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";

interface PyProxy {
  destroy?: () => void;
}

interface PyodideApi {
  runPythonAsync: (code: string) => Promise<unknown>;
  globals: { get: (name: string) => ((raw: unknown) => unknown) & PyProxy };
  toPy: (value: unknown) => PyProxy;
  setStdout?: (options: { batched: (line: string) => void }) => void;
  setStderr?: (options: { batched: (line: string) => void }) => void;
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<RunMessage>) => void) | null;
  postMessage: (message: WorkerResponse) => void;
};

const logs: { lines: string[] } = { lines: [] };
let pyodidePromise: Promise<PyodideApi> | null = null;
let busy = false;

function post(message: WorkerResponse) {
  scope.postMessage(message);
}

function ensurePyodide(): Promise<PyodideApi> {
  if (!pyodidePromise) pyodidePromise = loadPyodideEngine();
  return pyodidePromise;
}

async function loadPyodideEngine(): Promise<PyodideApi> {
  const loader = new Function("url", "return import(url)") as (url: string) => Promise<{
    loadPyodide: (options: { indexURL: string }) => Promise<PyodideApi>;
  }>;
  const module = await loader(`${PYODIDE_URL}pyodide.mjs`);
  const loaded = await module.loadPyodide({ indexURL: PYODIDE_URL });
  const push = (line: string) => {
    logs.lines.push(line);
    if (logs.lines.length > 40) logs.lines.shift();
  };
  loaded.setStdout?.({ batched: push });
  loaded.setStderr?.({ batched: push });
  await loaded.runPythonAsync(`
class _State:
    def __init__(self, raw):
        def maybe(key):
            value = raw[key]
            if value is None:
                return None
            return float(value)

        def num_map(key):
            return {str(name): float(value) for name, value in dict(raw[key]).items()}

        self.timestamp = int(raw["timestamp"])
        self.premium = maybe("premium")
        self.nav = maybe("nav")
        self.cash = float(raw["cash"])
        self.position = {str(name): int(value) for name, value in dict(raw["position"]).items()}
        self.mid = num_map("mid")
        self.best_bid = num_map("best_bid")
        self.best_ask = num_map("best_ask")
`);
  return loaded;
}

async function run(message: RunMessage) {
  const engine = await ensurePyodide();
  logs.lines = [];
  await engine.runPythonAsync(`${message.code}\n\n_trader = Trader()\n`);
  await engine.runPythonAsync(`
def _floor_step(raw):
    import json
    state = _State(raw)
    try:
        orders = _trader.run(state)
    except Exception as exc:
        raise RuntimeError("Tick %s: %s" % (state.timestamp, exc)) from exc
    if orders is None:
        orders = []
    if isinstance(orders, dict):
        orders = [orders]
    clean = []
    for order in list(orders):
        if not isinstance(order, dict):
            continue
        try:
            item = {
                "symbol": str(order.get("symbol", "")).strip(),
                "side": str(order.get("side", "")).strip().lower(),
                "qty": int(order.get("qty", 0) or 0),
            }
        except Exception:
            continue
        price = order.get("price", None)
        if price is not None:
            item["price"] = float(price)
        clean.append(item)
    return json.dumps(clean)
`);
  const step = engine.globals.get("_floor_step");
  const state = emptyState(message.symbols);
  const ordersByTick = [];
  const started = Date.now();
  try {
    for (let index = 0; index < message.tape.length; index += 1) {
      if (Date.now() - started > 45_000) {
        throw new Error("This run did not finish within 45 seconds. Look for a loop that never ends.");
      }
      const tick = message.tape[index];
      const raw = studentState(state, tick, message.symbols, message.etf);
      const pyRaw = engine.toPy(raw);
      let produced: unknown;
      try {
        produced = step(pyRaw);
      } finally {
        pyRaw.destroy?.();
      }
      const json = typeof produced === "string" ? produced : String(produced);
      if (typeof produced === "object" && produced && "destroy" in produced) {
        (produced as PyProxy).destroy?.();
      }
      const orders = ordersFromJson(json, message.symbols);
      ordersByTick.push(orders);
      applyTick(state, tick, orders, message.limits);
      if (index % 40 === 0) {
        post({ type: "progress", id: message.id, tick: index, total: message.tape.length });
      }
    }
  } finally {
    step.destroy?.();
  }
  post({
    type: "result",
    id: message.id,
    which: message.which,
    ordersByTick,
    log: logs.lines.join("\n"),
  });
}

void ensurePyodide()
  .then(() => post({ type: "ready" }))
  .catch((reason: unknown) => {
    post({
      type: "error",
      id: 0,
      message: reason instanceof Error ? reason.message : "Python did not load.",
    });
  });

scope.onmessage = (event) => {
  if (busy) return;
  busy = true;
  void run(event.data)
    .catch((reason: unknown) => {
      post({
        type: "error",
        id: event.data.id,
        message: reason instanceof Error ? reason.message : "The strategy stopped.",
      });
    })
    .finally(() => {
      busy = false;
    });
};
