'use client';

import { useState } from 'react';
import { useT } from '@/i18n/client';

export default function ShareButton({ reviewId }: { reviewId: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = `${window.location.origin}${window.location.pathname}#review-${reviewId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard needs a secure page (https or localhost): fall back to a prompt.
      window.prompt(t.card.copyPrompt, url);
    }
  }

  return (
    <button type="button" className="link-action" onClick={share}>
      {copied ? t.card.linkCopied : t.card.share}
    </button>
  );
}
