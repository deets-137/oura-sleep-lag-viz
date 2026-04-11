// oura/front_end/src/context/ThemeContext.tsx
// Provides theme state and toggle across the app.
// Exports: ThemeContext, ThemeProvider, useTheme

import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { applyTheme, themes } from '../theme/themes.js';
import type { ThemeName } from '../types/oura.js';

// ─────────────────────────────────────────────────────────────────────────────

interface ThemeContextValue {
  theme: ThemeName;
  setTheme: (t: ThemeName) => void;
  themeNames: ThemeName[];
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const STORAGE_KEY = 'oura-theme';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeName>(() => {
    const stored = localStorage.getItem(STORAGE_KEY) as ThemeName | null;
    return stored && stored in themes ? stored : 'abyss';
  });

  useEffect(() => {
    applyTheme(theme);
    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  // Apply on first mount so SSR/hydration picks the right theme immediately
  useEffect(() => { applyTheme(theme); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const setTheme = (t: ThemeName) => setThemeState(t);
  const themeNames = Object.keys(themes) as ThemeName[];

  return (
    <ThemeContext.Provider value={{ theme, setTheme, themeNames }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
