import React, { createContext, useContext, useEffect, useState } from 'react';
import type { AccentKey } from '../types';

export interface AccentOption {
  key: AccentKey;
  label: string;
  swatch: string;
}

export const ACCENT_OPTIONS: AccentOption[] = [
  { key: 'blue', label: 'Xanh dương CND', swatch: '#1d4ed8' },
  { key: 'navy', label: 'Xanh navy', swatch: '#0f3a6d' },
  { key: 'cyan', label: 'Xanh biển', swatch: '#0369a1' },
  { key: 'indigo', label: 'Xanh chàm', swatch: '#4338ca' },
  { key: 'emerald', label: 'Xanh ngọc', swatch: '#047857' },
  { key: 'slate', label: 'Xám than', swatch: '#1e293b' },
];

interface ThemeContextValue {
  mode: 'light' | 'dark';
  accent: AccentKey;
  toggleMode: () => void;
  setMode: (mode: 'light' | 'dark') => void;
  setAccent: (accent: AccentKey) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const MODE_STORAGE_KEY = 'hrcnd_theme_mode';
const ACCENT_STORAGE_KEY = 'hrcnd_theme_accent';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem(MODE_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch { /* ignore */ }
    return 'light';
  });

  const [accent, setAccentState] = useState<AccentKey>(() => {
    try {
      const saved = localStorage.getItem(ACCENT_STORAGE_KEY);
      if (saved && ACCENT_OPTIONS.some((o) => o.key === saved)) return saved as AccentKey;
    } catch { /* ignore */ }
    return 'blue';
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', mode === 'dark');
    root.setAttribute('data-accent', accent);
    try {
      localStorage.setItem(MODE_STORAGE_KEY, mode);
      localStorage.setItem(ACCENT_STORAGE_KEY, accent);
    } catch { /* ignore */ }
  }, [mode, accent]);

  const toggleMode = () => setModeState((prev) => (prev === 'light' ? 'dark' : 'light'));

  return (
    <ThemeContext.Provider value={{ mode, accent, toggleMode, setMode: setModeState, setAccent: setAccentState }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
