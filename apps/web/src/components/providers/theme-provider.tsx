"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/components/providers/auth-provider";
import type { AccentName, Density, Preferences, ThemeMode } from "@/lib/types";
import { DEFAULT_PREFERENCES } from "@/lib/types";

const STORAGE_KEYS = {
  theme: "pdfchat:theme",
  accent: "pdfchat:accent",
  density: "pdfchat:density",
  reduceMotion: "pdfchat:reduce-motion",
} as const;

interface ThemeContextValue {
  mode: ThemeMode;
  resolvedTheme: "light" | "dark";
  accent: AccentName;
  density: Density;
  reduceMotion: boolean;
  setTheme: (mode: ThemeMode) => void;
  setAccent: (accent: AccentName) => void;
  setDensity: (density: Density) => void;
  setReduceMotion: (reduce: boolean) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readLocal<T extends string | boolean>(key: string, fallback: T, allowed?: readonly string[]): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    if (typeof fallback === "boolean") return (raw === "true") as T;
    if (allowed && !allowed.includes(raw)) return fallback;
    return raw as T;
  } catch {
    return fallback;
  }
}

function writeLocal(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage can be disabled (private mode); preference still applies for this session.
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user, updatePreferences } = useAuth();
  const [local, setLocal] = useState<Preferences>(() => ({
    ...DEFAULT_PREFERENCES,
    theme: readLocal<ThemeMode>(STORAGE_KEYS.theme, "system", ["light", "dark", "system"]),
    accent: readLocal<AccentName>(STORAGE_KEYS.accent, "blue", ["blue", "indigo", "violet", "teal", "orange", "pink"]),
    density: readLocal<Density>(STORAGE_KEYS.density, "comfortable", ["comfortable", "compact"]),
    reduceMotion: readLocal<boolean>(STORAGE_KEYS.reduceMotion, false),
  }));
  const [systemDark, setSystemDark] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const prefs = user ? { ...DEFAULT_PREFERENCES, ...user.preferences } : local;
  const mode = prefs.theme;
  const accent = prefs.accent;
  const density = prefs.density;
  const reduceMotion = prefs.reduce_motion;
  const resolvedTheme: "light" | "dark" = mode === "system" ? (systemDark ? "dark" : "light") : mode;

  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => setSystemDark(query.matches);
    apply();
    setHydrated(true);
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  // Mirror the active preferences to localStorage (keeps pre-auth pages & next paint consistent).
  useEffect(() => {
    if (!hydrated) return;
    writeLocal(STORAGE_KEYS.theme, mode);
    writeLocal(STORAGE_KEYS.accent, accent);
    writeLocal(STORAGE_KEYS.density, density);
    writeLocal(STORAGE_KEYS.reduceMotion, String(reduceMotion));
  }, [hydrated, mode, accent, density, reduceMotion]);

  // Apply tokens to <html>.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", resolvedTheme === "dark");
    root.dataset.accent = accent;
    root.dataset.density = density;
    root.dataset.reduceMotion = String(reduceMotion);
    root.style.colorScheme = resolvedTheme;
  }, [resolvedTheme, accent, density, reduceMotion]);

  const persist = useCallback(
    (partial: Partial<Preferences>) => {
      setLocal((prev) => ({ ...prev, ...partial }));
      const keys: Record<string, string> = {};
      if (partial.theme !== undefined) keys[STORAGE_KEYS.theme] = partial.theme;
      if (partial.accent !== undefined) keys[STORAGE_KEYS.accent] = partial.accent;
      if (partial.density !== undefined) keys[STORAGE_KEYS.density] = partial.density;
      if (partial.reduce_motion !== undefined) keys[STORAGE_KEYS.reduceMotion] = String(partial.reduce_motion);
      for (const [key, value] of Object.entries(keys)) writeLocal(key, value);
      if (user) void updatePreferences(partial).catch(() => {});
    },
    [user, updatePreferences],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      resolvedTheme,
      accent,
      density,
      reduceMotion,
      setTheme: (next) => persist({ theme: next }),
      setAccent: (next) => persist({ accent: next }),
      setDensity: (next) => persist({ density: next }),
      setReduceMotion: (next) => persist({ reduce_motion: next }),
      toggleTheme: () => persist({ theme: resolvedTheme === "dark" ? "light" : "dark" }),
    }),
    [mode, resolvedTheme, accent, density, reduceMotion, persist],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}

export const THEME_INIT_SCRIPT = `(function(){try{var d=document.documentElement;var t=localStorage.getItem('pdfchat:theme')||'system';var dark=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(dark)d.classList.add('dark');d.dataset.accent=localStorage.getItem('pdfchat:accent')||'blue';d.dataset.density=localStorage.getItem('pdfchat:density')||'comfortable';d.dataset.reduceMotion=localStorage.getItem('pdfchat:reduce-motion')||'false';}catch(e){}})();`;
