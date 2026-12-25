import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getEngine, type Engine, type EngineStatus } from '../lib/engine';

interface EngineContextValue {
  engine: Engine;
  status: EngineStatus;
  reconnect: () => void;
}

const EngineContext = createContext<EngineContextValue | null>(null);

export function EngineProvider({ children }: { children: ReactNode }) {
  const engine = useMemo(() => getEngine(), []);
  const [status, setStatus] = useState<EngineStatus>(engine.status);

  useEffect(() => {
    const off = engine.onStatus(setStatus);
    engine.init().catch(() => {
      /* status already reflects the error */
    });
    return off;
  }, [engine]);

  const value = useMemo<EngineContextValue>(
    () => ({
      engine,
      status,
      reconnect: () => {
        engine.reconnect().catch(() => {});
      },
    }),
    [engine, status],
  );

  return <EngineContext.Provider value={value}>{children}</EngineContext.Provider>;
}

export function useEngine(): EngineContextValue {
  const ctx = useContext(EngineContext);
  if (!ctx) throw new Error('useEngine must be used inside EngineProvider');
  return ctx;
}
