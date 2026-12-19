import { useState, useEffect, useCallback } from 'react';
import type { AppTheme } from '../types';

const GLOBAL_THEME_KEY = 'delta_brothers_theme';
const userThemeKey = (userId: string) => `delta_brothers_theme_${userId}`;

function readStoredTheme(userId?: string | null): AppTheme {
  if (typeof window === 'undefined') return 'oled';
  try {
    if (userId) {
      const perUser = localStorage.getItem(userThemeKey(userId));
      if (perUser === 'light' || perUser === 'oled') return perUser;
    }
    const global = localStorage.getItem(GLOBAL_THEME_KEY);
    if (global === 'light' || global === 'oled') return global;
  } catch {
    // fallback
  }
  return 'oled';
}

export function applyThemeToDocument(theme: AppTheme) {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  if (theme === 'light') {
    html.classList.add('light');
    html.classList.remove('dark');
  } else {
    html.classList.remove('light');
    html.classList.add('dark');
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme === 'light' ? '#ffffff' : '#000000');
  }
}

export function useTheme(userId?: string | null) {
  const [theme, setThemeState] = useState<AppTheme>(() => readStoredTheme(userId));

  // Recarrega o tema salvo daquele integrante ao trocar de usuário
  useEffect(() => {
    const resolved = readStoredTheme(userId);
    setThemeState(resolved);
    applyThemeToDocument(resolved);
  }, [userId]);

  // Garante aplicação imediata no DOM sempre que o tema mudar
  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const setTheme = useCallback(
    (next: AppTheme) => {
      setThemeState(next);
      applyThemeToDocument(next);
      try {
        localStorage.setItem(GLOBAL_THEME_KEY, next);
        if (userId) {
          localStorage.setItem(userThemeKey(userId), next);
        }
      } catch {
        // ignore storage errors
      }
    },
    [userId]
  );

  return { theme, setTheme };
}
