'use client';

import { useT } from '@/i18n/client';

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  const { t } = useT();
  return (
    <main className="page-message">
      <h1>{t.error.title}</h1>
      <p className="form-error">{error.message}</p>
      <button className="btn" type="button" onClick={reset}>{t.error.retry}</button>
    </main>
  );
}
