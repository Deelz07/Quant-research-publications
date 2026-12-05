import { useEffect, useRef, useState } from "react";
import type { DatasetName, RunMessage, WorkerResponse } from "../sim/protocol.ts";
import type { Order } from "../sim/types.ts";

export interface AlgoResult {
  id: number;
  which: DatasetName;
  orders: Order[][];
  log: string;
}

export function useAlgo(enabled: boolean, onResult: (result: AlgoResult) => void) {
  const workerRef = useRef<Worker | null>(null);
  const runLock = useRef(false);
  const onResultRef = useRef(onResult);
  const [boot, setBoot] = useState(0);
  const [ready, setReady] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ tick: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState("");
  const nextId = useRef(1);

  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  useEffect(() => {
    if (!enabled) return;
    const worker = new Worker(new URL("../workers/pyodideWorker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data;
      if (message.type === "ready") {
        setReady(true);
        setError(null);
        return;
      }
      if (message.type === "progress") {
        setProgress({ tick: message.tick, total: message.total });
        return;
      }
      if (message.type === "error") {
        runLock.current = false;
        setRunning(false);
        setError(message.message);
        return;
      }
      runLock.current = false;
      setRunning(false);
      setProgress(null);
      setLog(message.log);
      onResultRef.current({
        id: message.id,
        which: message.which,
        orders: message.ordersByTick,
        log: message.log,
      });
    };
    return () => {
      worker.terminate();
      if (workerRef.current === worker) workerRef.current = null;
    };
  }, [boot, enabled]);

  function run(input: Omit<RunMessage, "type" | "id">) {
    const worker = workerRef.current;
    if (!worker || !ready || runLock.current) return;
    runLock.current = true;
    setRunning(true);
    setError(null);
    setProgress({ tick: 0, total: input.tape.length });
    const id = nextId.current;
    nextId.current += 1;
    const message: RunMessage = { type: "run", id, ...input };
    worker.postMessage(message);
  }

  function stop() {
    workerRef.current?.terminate();
    workerRef.current = null;
    runLock.current = false;
    setRunning(false);
    setReady(false);
    setProgress(null);
    setBoot((value) => value + 1);
  }

  return { ready, running, progress, error, log, run, stop };
}
