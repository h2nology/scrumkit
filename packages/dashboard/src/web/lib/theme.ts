import { useSyncExternalStore } from 'react';

export type ThemeMode = 'light' | 'dark' | 'system';
const KEY = 'scrum-dashboard-theme';
const listeners = new Set<() => void>();
const media = window.matchMedia('(prefers-color-scheme: dark)');

function getMode(): ThemeMode {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

const isDark = () => (getMode() === 'system' ? media.matches : getMode() === 'dark');

function apply() {
  document.documentElement.classList.toggle('dark', isDark());
  listeners.forEach((l) => l());
}

media.addEventListener('change', apply);

export function setThemeMode(mode: ThemeMode) {
  try {
    if (mode === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, mode);
  } catch {
    // Storage is unavailable: the choice lasts for this page only.
  }
  apply();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useTheme() {
  const mode = useSyncExternalStore(subscribe, getMode);
  const dark = useSyncExternalStore(subscribe, isDark);
  return { mode, dark };
}
