// oura/front_end/src/context/DataContext.tsx
// Fetches and holds all Oura data; provides date-range filtering.
// Exports: DataContext, DataProvider, useData

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';
import type { DailyRecord, Insights } from '../types/oura.js';

// ─────────────────────────────────────────────────────────────────────────────

interface DataContextValue {
  allData:    DailyRecord[];
  filtered:   DailyRecord[];
  insights:   Insights | null;
  dateRange:  [string, string];
  dataExtent: [string, string];
  setDateRange: (range: [string, string]) => void;
  loading:    boolean;
  error:      string | null;
}

const DataContext = createContext<DataContextValue | null>(null);

const API = '/api';

export function DataProvider({ children }: { children: ReactNode }) {
  const [allData,    setAllData]    = useState<DailyRecord[]>([]);
  const [insights,   setInsights]   = useState<Insights | null>(null);
  const [dataExtent, setDataExtent] = useState<[string, string]>(['', '']);
  const [dateRange,  setDateRange]  = useState<[string, string]>(['', '']);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState<string | null>(null);

  // ── Initial load: date extent + insights + full dataset ───────────────────
  useEffect(() => {
    (async () => {
      try {
        setLoading(true);

        const [rangeRes, insightsRes] = await Promise.all([
          fetch(`${API}/data/range`),
          fetch(`${API}/data/insights`),
        ]);

        if (!rangeRes.ok || !insightsRes.ok) throw new Error('Failed to load data');

        const range    = await rangeRes.json()    as { min: string; max: string };
        const insights = await insightsRes.json() as Insights;

        setDataExtent([range.min, range.max]);
        setInsights(insights);

        // Default view: last 90 days
        const to   = range.max;
        const from = offsetDate(range.max, -90) < range.min ? range.min : offsetDate(range.max, -90);
        setDateRange([from, to]);

        // Fetch the full dataset for timeline context (all 460 days)
        const dataRes = await fetch(`${API}/data/daily?from=${range.min}&to=${range.max}`);
        if (!dataRes.ok) throw new Error('Failed to load daily data');
        setAllData(await dataRes.json() as DailyRecord[]);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Unknown error');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // ── Derived: filter allData by current dateRange in-memory ───────────────
  const filtered = allData.filter(
    r => r.date >= dateRange[0] && r.date <= dateRange[1]
  );

  const handleSetDateRange = useCallback((range: [string, string]) => {
    setDateRange(range);
  }, []);

  return (
    <DataContext.Provider value={{
      allData,
      filtered,
      insights,
      dateRange,
      dataExtent,
      setDateRange: handleSetDateRange,
      loading,
      error,
    }}>
      {children}
    </DataContext.Provider>
  );
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}

// ─────────────────────────────────────────────────────────────────────────────
// Utility

function offsetDate(dateStr: string, days: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
