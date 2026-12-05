import { useEffect, useState } from "react";
import { parseTape } from "../sim/parse.ts";
import type { Tick } from "../sim/types.ts";

export function useTape(url: string): { tape: Tick[] | null; error: string | null } {
  const [tape, setTape] = useState<Tick[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load the tape (${response.status}).`);
        return response.text();
      })
      .then((text) => {
        if (!cancelled) setTape(parseTape(text));
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load the tape.");
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  return { tape, error };
}
