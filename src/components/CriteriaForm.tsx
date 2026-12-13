'use client';

import { useActionState, useState } from 'react';
import { submitEvaluation, type EvalState } from '@/app/evaluate/actions';
import { useT } from '@/i18n/client';
import { fmt } from '@/i18n/dictionaries';

export type CriteriaGroup = { id: string; name: string; criteria: { id: string; content: string }[] };

// Form chấm 1–5 cho từng tiêu chí. Dùng lại kiểu nút số .num-input của form đánh giá sẵn có.
export default function CriteriaForm({ assignmentId, groups }: { assignmentId: string; groups: CriteriaGroup[] }) {
  const { t } = useT();
  const [state, action, pending] = useActionState<EvalState, FormData>(
    submitEvaluation.bind(null, assignmentId),
    {},
  );
  const [scores, setScores] = useState<Record<string, number>>({});
  const [comment, setComment] = useState('');

  const total = groups.reduce((n, g) => n + g.criteria.length, 0);
  const left = total - Object.keys(scores).length;

  return (
    <form className="review-form criteria-form" action={action}>
      <p className="form-note">{t.evaluate.scale}</p>

      {groups.map((g) => (
        <fieldset key={g.id} className="crit-group">
          <legend>{g.name}</legend>
          {g.criteria.map((c) => (
            <div key={c.id} className="crit-row">
              <span id={`c-${c.id}`}>{c.content}</span>
              {/* Ô ẩn mang điểm lên server dưới tên score_<id> */}
              <input type="hidden" name={`score_${c.id}`} value={scores[c.id] ?? ''} />
              <div className="num-input" role="group" aria-labelledby={`c-${c.id}`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={scores[c.id] === n ? 'on' : ''}
                    aria-pressed={scores[c.id] === n}
                    onClick={() => setScores((s) => ({ ...s, [c.id]: n }))}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </fieldset>
      ))}

      <div>
        <label htmlFor="comment">{t.evaluate.comment}</label>
        <textarea
          id="comment"
          name="comment"
          rows={4}
          maxLength={2000}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={t.evaluate.placeholder}
        />
      </div>

      {left > 0 && <p className="form-note">{fmt(t.evaluate.missing, { n: total, left })}</p>}
      {state.error && <p className="form-error" role="alert">{state.error}</p>}

      <button className="btn" type="submit" disabled={pending || left > 0}>
        {pending ? t.evaluate.submitting : t.evaluate.submit}
      </button>
      <p className="form-note">🔒 {t.evaluate.anonymous}</p>
    </form>
  );
}
