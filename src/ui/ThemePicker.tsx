import { useEffect, useState } from 'react';

/**
 * Choosing the page. Light is the book's own identity, so it is the
 * canonical look — but the app is played at tables in the dark, and the
 * OS preference alone was the only say a player had.
 *
 * Three states, not two: an explicit choice stamps `data-theme` on the
 * root so it beats the OS in either direction, while "match system"
 * removes the stamp and lets `prefers-color-scheme` decide again.
 */
export type ThemeChoice = 'system' | 'light' | 'dark';

const KEY = 'lagalag.theme';

function load(): ThemeChoice {
  if (typeof localStorage === 'undefined') return 'system';
  const stored = localStorage.getItem(KEY);
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

/** Applied before first paint (main.tsx), so the choice holds wherever the picker is. */
export function applySavedTheme(): void {
  applyTheme(load());
}

export function applyTheme(choice: ThemeChoice): void {
  const root = document.documentElement;
  if (choice === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', choice);
}

export function ThemePicker() {
  const [choice, setChoice] = useState<ThemeChoice>(load);

  useEffect(() => {
    applyTheme(choice);
    localStorage.setItem(KEY, choice);
  }, [choice]);

  return (
    <label className="theme-pick">
      Page
      <select value={choice} onChange={(e) => setChoice(e.target.value as ThemeChoice)}>
        <option value="light">Parchment</option>
        <option value="dark">Candlelight</option>
        <option value="system">Match system</option>
      </select>
    </label>
  );
}
