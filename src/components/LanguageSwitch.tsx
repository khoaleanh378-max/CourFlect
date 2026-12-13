'use client';

import { useTransition } from 'react';
import { setLocale } from '@/app/preferences';
import { useT } from '@/i18n/client';

export default function LanguageSwitch() {
  const { locale, t } = useT();
  const [pending, start] = useTransition();

  return (
    <div className="seg" role="group" aria-label={t.prefs.language}>
      {(['en', 'vi'] as const).map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={locale === l}
          disabled={pending}
          onClick={() => locale !== l && start(() => setLocale(l))}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
