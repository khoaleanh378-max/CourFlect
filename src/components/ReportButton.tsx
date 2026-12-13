'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { reportReview } from '@/app/lecturers/[id]/actions';
import { useT } from '@/i18n/client';

export default function ReportButton({
  reviewId,
  lecturerId,
  signedIn,
}: {
  reviewId: string;
  lecturerId: string;
  signedIn: boolean;
}) {
  const { t } = useT();
  const router = useRouter();
  const [status, setStatus] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');

  async function report() {
    if (!signedIn) {
      router.push(`/login?next=/lecturers/${lecturerId}`);
      return;
    }
    if (!window.confirm(t.card.reportConfirm)) return;
    setStatus('sending');
    const res = await reportReview(reviewId);
    setStatus(res.error ? 'error' : 'done');
  }

  return (
    <button type="button" className="link-action" onClick={report} disabled={status === 'sending' || status === 'done'}>
      {status === 'done' ? t.card.reported : status === 'error' ? t.card.reportRetry : t.card.report}
    </button>
  );
}
