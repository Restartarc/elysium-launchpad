import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SAMPLE_MODE } from "../chain/config";
import { sampleLaunches } from "./sample";
import type { Launch } from "./types";

interface Ctx { launches: Launch[]; loading: boolean; error?: string; now: number; refresh: () => Promise<void>; sample: boolean }
const DataCtx = createContext<Ctx | null>(null);
export const useData = () => useContext(DataCtx)!;
export const useLaunch = (id?: string) => {
  const { launches } = useData();
  return launches.find((l) => l.id.toLowerCase() === id?.toLowerCase() || l.token.toLowerCase() === id?.toLowerCase());
};

export function DataProvider({ children }: { children: ReactNode }) {
  const [launches, setLaunches] = useState<Launch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [now, setNow] = useState(Date.now());

  const [offset, setOffset] = useState(0); // live mode: chain clock minus browser clock
  const sampleLoaded = useRef(false);
  const refresh = useCallback(async () => {
    if (SAMPLE_MODE) {
      if (!sampleLoaded.current) { sampleLoaded.current = true; setLaunches(await sampleLaunches()); setLoading(false); }
      return;
    }
    try {
      const [{ loadAllLaunches }, { publicClient }] = await Promise.all([import("../chain/live"), import("../chain/wallet")]);
      const [list, block] = await Promise.all([loadAllLaunches(), publicClient.getBlock()]);
      setOffset(Number(block.timestamp) * 1000 - Date.now());
      setLaunches(list); setError(undefined);
    }
    catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    refresh();
    if (SAMPLE_MODE) return;
    const t = window.setInterval(() => { if (!document.hidden) refresh(); }, 12_000);
    return () => window.clearInterval(t);
  }, [refresh]);
  useEffect(() => { setNow(Date.now() + offset); const t = window.setInterval(() => setNow(Date.now() + offset), 1000); return () => window.clearInterval(t); }, [offset]);

  const value = useMemo(() => ({ launches, loading, error, now, refresh, sample: SAMPLE_MODE }), [launches, loading, error, now, refresh]);
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}
