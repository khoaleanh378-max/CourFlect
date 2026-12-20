// src/components/EvaluationForm.tsx
'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { submitEvaluation, type FormState } from '@/app/lecturers/[id]/reflect/actions';
import { useT } from '@/i18n/client';
import { fmt } from '@/i18n/dictionaries';
import type { CriteriaGroup } from '@/lib/reflect';
import { ArrowRightIcon } from './Icons';

const LEVELS = [1, 2, 3, 4, 5];

// Figma trang 6: phiếu đánh giá giảng dạy, tách riêng khỏi phần nhận xét.
// Gửi phiếu → submit_evaluation (ẩn danh) → chuyển sang trang nhận xét.
export default function EvaluationForm({
  lecturerId,
  subjectId,
  assignmentId,
  groups,
  skipHref,
}: {
  lecturerId: string;
  subjectId: string;
  assignmentId: string;
  groups: CriteriaGroup[];
  skipHref: string;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState<FormState, FormData>(submitEvaluation, {});
  const [scores, setScores] = useState<Record<string, number>>({});
  const total = groups.reduce((n, g) => n + g.criteria.length, 0);
  const left = total - Object.keys(scores).length;
  let n = 0; // STT chạy liên tục qua các nhóm: 01, 02, ...

  return (
    <form action={action}>
      <input type="hidden" name="lecturerId" value={lecturerId} />
      <input type="hidden" name="subjectId" value={subjectId} />
      <input type="hidden" name="assignmentId" value={assignmentId} />

      <h2 className="flow-title">{t.flow.formTitle}</h2>
      <div className="crit-panel">
        <div className="crit-head" aria-hidden="true">
          <span>{t.flow.stt}</span>
          <span>{t.flow.criterion}</span>
          <span>{t.flow.level}</span>
        </div>
        <p className="crit-scale">{t.flow.scale}</p>

        {groups.map((g) => (
          <fieldset key={g.id} className="crit-group">
            <legend>{g.name}</legend>
            <div className="crit-levels" aria-hidden="true">
              {LEVELS.map((l) => <span key={l}>{l}</span>)}
            </div>
            <div className="crit-rows">
              {g.criteria.map((c) => {
                n += 1;
                return (
                  <div key={c.id} className="crit-row" role="radiogroup" aria-labelledby={`c-${c.id}`}>
                    <span className="crit-no">{String(n).padStart(2, '0')}</span>
                    <span className="crit-text" id={`c-${c.id}`}>{c.content}</span>
                    <span className="crit-radios">
                      {LEVELS.map((l) => (
                        <label key={l} className="crit-radio">
                          <input
                            type="radio"
                            name={`score_${c.id}`}
                            value={l}
                            checked={scores[c.id] === l}
                            onChange={() => setScores((s) => ({ ...s, [c.id]: l }))}
                          />
                          <span className="visually-hidden">{l}</span>
                        </label>
                      ))}
                    </span>
                  </div>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>

      {left > 0 && <p className="form-note flow-hint">{fmt(t.flow.missing, { n: total, left })}</p>}
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <p className="form-note flow-hint">🔒 {t.evaluate.anonymous}</p>
      <div className="flow-actions in-form">
        <Link href={skipHref} className="pill-btn ghost">{t.flow.skip}</Link>
        <button type="submit" className="pill-btn white" disabled={pending || left > 0}>
          {pending ? t.flow.saving : t.flow.sendForm} <ArrowRightIcon />
        </button>
      </div>
    </form>
  );
}
