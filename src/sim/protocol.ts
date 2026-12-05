import type { Order, Tick } from "./types.ts";

export type DatasetName = "train" | "test";

export interface RunMessage {
  type: "run";
  id: number;
  which: DatasetName;
  code: string;
  tape: Tick[];
  symbols: string[];
  limits: Record<string, number>;
  etf: { fund: string; legs: string[] } | null;
}

export type WorkerResponse =
  | { type: "ready" }
  | { type: "progress"; id: number; tick: number; total: number }
  | { type: "result"; id: number; which: DatasetName; ordersByTick: Order[][]; log: string }
  | { type: "error"; id: number; message: string };
