'use client';

import { useTransition } from 'react';
import { setTheme } from '@/app/preferences';
import { useT } from '@/i18n/client';
import { MoonIcon, SunIcon } from './Icons';

// Both icons are always rendered; CSS shows the right one for the active theme
// (so it is correct on first paint, even when the theme follows the system setting).
export default function ThemeToggle({ theme }: { theme: 'light' | 'dark' | 'system' }) {
  const { t } = useT();
  const [, start] = useTransition();

  function toggle() {
    const current =
      theme !== 'system'
        ? theme
        : window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next; // instant feedback
    start(() => setTheme(next));
  }

  return (
    <button type="button" className="icon-btn" onClick={toggle} aria-label={`${t.prefs.toDark} / ${t.prefs.toLight}`} title={`${t.prefs.toDark} / ${t.prefs.toLight}`}>
      <MoonIcon className="icon-moon" />
      <SunIcon className="icon-sun" />
    </button>
  );
}
