// src/components/ReviewForm.tsx
'use client';

import { useActionState, useMemo, useState } from 'react';
import { submitReview, type FormState } from '@/app/lecturers/[id]/reflect/actions';
import { useT } from '@/i18n/client';
import { fmt, tagLabel } from '@/i18n/dictionaries';
import type { MyReview, Tag } from '@/lib/types';
import StarInput from './StarInput';
import { CheckIcon, ThumbDownIcon, ThumbUpIcon } from './Icons';

const MAX_TRAITS = 5;

// Figma trang 7: phần nhận xét, tách riêng khỏi phiếu đánh giá. Gửi → submit_review → PhoBERT chạy nền.
export default function ReviewForm({
  lecturerId,
  subjectId,
  tags,
  mine,
}: {
  lecturerId: string;
  subjectId: string | null; // null: môn chưa có trong lecturer_subjects → lưu review không kèm môn
  tags: Tag[];
  mine: MyReview | null;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState<FormState, FormData>(submitReview, {});

  // Điền sẵn nếu đã từng nhận xét giảng viên này (gửi lại = cập nhật)
  const [rating, setRating] = useState(Number(mine?.rating ?? 0));
  const [difficulty, setDifficulty] = useState(Number(mine?.difficulty ?? 0));
  const [would, setWould] = useState<'' | 'yes' | 'no'>(
    mine?.would_take_again == null ? '' : mine.would_take_again ? 'yes' : 'no',
  );
  const [picked, setPicked] = useState<string[]>(mine?.tag_ids ?? []);
  const [comment, setComment] = useState(mine?.comment ?? '');

  return (
    <form action={action} className="review-form">
      <input type="hidden" name="lecturerId" value={lecturerId} />
      <input type="hidden" name="subjectId" value={subjectId ?? ''} />
      <input type="hidden" name="rating" value={rating || ''} />
      <input type="hidden" name="difficulty" value={difficulty || ''} />
      <input type="hidden" name="wouldTakeAgain" value={would} />
      {picked.map((id) => <input key={id} type="hidden" name="tags" value={id} />)}

      <div className="q-row">
        <span className="q-label" id="q-rate">{t.flow.rate}</span>
        <StarInput value={rating} onChange={setRating} labelledBy="q-rate" ends={[t.flow.bad, t.flow.good]} />
      </div>
      <div className="q-row">
        <span className="q-label" id="q-diff">{t.flow.diff}</span>
        <StarInput value={difficulty} onChange={setDifficulty} labelledBy="q-diff" ends={[t.flow.easy, t.flow.hard]} />
      </div>
      <div className="q-row">
        <span className="q-label" id="q-again">{t.flow.again}</span>
        <div className="thumbs" role="group" aria-labelledby="q-again">
          <button type="button" aria-pressed={would === 'yes'} aria-label={t.flow.yes} title={t.flow.yes}
            onClick={() => setWould(would === 'yes' ? '' : 'yes')}>
            <ThumbUpIcon />
          </button>
          <button type="button" aria-pressed={would === 'no'} aria-label={t.flow.no} title={t.flow.no}
            onClick={() => setWould(would === 'no' ? '' : 'no')}>
            <ThumbDownIcon />
          </button>
        </div>
      </div>

      <div className="q-block">
        <span className="q-label" id="q-traits">{fmt(t.flow.traits, { max: MAX_TRAITS })}</span>
        <TagInput tags={tags} picked={picked} setPicked={setPicked} labelledBy="q-traits" />
      </div>

      <div className="q-block">
        <label className="q-label" htmlFor="comment">{t.flow.comment}</label>
        <textarea
          id="comment"
          name="comment"
          rows={4}
          maxLength={2000}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={t.flow.commentPlaceholder}
        />
        <span className="char-count">{comment.length}/2000</span>
      </div>

      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <p className="form-note">🔒 {t.form.note}</p>

      <div className="flow-actions">
        <button type="submit" className="pill-btn white" disabled={pending || !rating || !difficulty}>
          {pending ? t.flow.saving : t.flow.done} <CheckIcon />
        </button>
      </div>
    </form>
  );
}

// Ô gắn thẻ kiểu AO3: gõ để lọc, Enter/bấm để thêm, × hoặc Backspace để bỏ. Chỉ chọn được thẻ có sẵn trong DB.
function TagInput({
  tags,
  picked,
  setPicked,
  labelledBy,
}: {
  tags: Tag[];
  picked: string[];
  setPicked: (fn: (p: string[]) => string[]) => void;
  labelledBy: string;
}) {
  const { t } = useT();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const full = picked.length >= MAX_TRAITS;

  const byId = useMemo(() => new Map(tags.map((x) => [x.id, x])), [tags]);
  const options = useMemo(() => {
    const q = text.trim().toLowerCase();
    return tags.filter(
      (x) =>
        !picked.includes(x.id) &&
        (!q || x.name.toLowerCase().includes(q) || tagLabel(t, x.name).toLowerCase().includes(q)),
    );
  }, [tags, picked, text, t]);

  function add(id: string) {
    setPicked((p) => (p.includes(id) || p.length >= MAX_TRAITS ? p : [...p, id]));
    setText('');
    setActive(0);
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault(); // không gửi form khi đang chọn thẻ
      if (options[active] && !full) add(options[active].id);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Backspace' && !text && picked.length) {
      setPicked((p) => p.slice(0, -1));
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div className="tag-input" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <ul className="tag-chips">
        {picked.map((id) => {
          const name = tagLabel(t, byId.get(id)?.name ?? '?');
          return (
            <li key={id}>
              {name}
              <button type="button" aria-label={fmt(t.flow.removeTrait, { name })} onClick={() => setPicked((p) => p.filter((x) => x !== id))}>
                ×
              </button>
            </li>
          );
        })}
        <li className="tag-typing">
          <input
            type="text"
            value={text}
            disabled={full}
            placeholder={full ? fmt(t.flow.traitsFull, { max: MAX_TRAITS }) : t.flow.traitsPlaceholder}
            aria-labelledby={labelledBy}
            aria-expanded={open}
            aria-controls="tag-options"
            role="combobox"
            aria-autocomplete="list"
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setText(e.target.value);
              setOpen(true);
              setActive(0);
            }}
            onKeyDown={onKey}
          />
        </li>
      </ul>
      {open && !full && (
        <ul className="tag-options" id="tag-options" role="listbox">
          {options.length === 0 ? (
            <li className="muted">{t.flow.traitsNone}</li>
          ) : (
            options.map((x, i) => (
              <li key={x.id} role="option" aria-selected={i === active}>
                <button type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => add(x.id)}>
                  {tagLabel(t, x.name)}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
