// src/components/ReflectFlow.tsx
'use client';

import { useActionState, useEffect, useMemo, useRef, useState } from 'react';
import { submitReflection, type ReflectState } from '@/app/lecturers/[id]/reflect/actions';
import { useT } from '@/i18n/client';
import { fmt, plural, tagLabel } from '@/i18n/dictionaries';
import type { CriteriaGroup } from '@/lib/reflect';
import type { Lecturer, MyReview, Subject, Tag } from '@/lib/types';
import { ReflectHero } from './ReflectHero';
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, ThumbDownIcon, ThumbUpIcon } from './Icons';

const MAX_TRAITS = 5;
const LEVELS = [1, 2, 3, 4, 5];

// Hai bước nằm trong CÙNG 1 form: bước 1 chỉ bị ẩn (hidden) chứ không bị gỡ khỏi DOM,
// nên điểm các tiêu chí vẫn được gửi lên khi bấm "All done" ở bước 2.
export default function ReflectFlow({
  lecturer,
  subject,
  reviewSubjectId,
  assignmentId,
  groups,
  tags,
  mine,
  note,
}: {
  lecturer: Lecturer;
  subject: Subject | null;
  reviewSubjectId: string | null;
  assignmentId: string | null; // null = không có bước 1
  groups: CriteriaGroup[];
  tags: Tag[];
  mine: MyReview | null;
  note: string | null;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState<ReflectState, FormData>(submitReflection, {});
  const hasForm = Boolean(assignmentId) && groups.length > 0;
  const [step, setStep] = useState<1 | 2>(hasForm ? 1 : 2);
  const top = useRef<HTMLDivElement>(null);

  // Lỗi ở bước nào thì quay về bước đó
  useEffect(() => {
    if (state.step) setStep(state.step);
  }, [state]);

  // Bước 1: điểm từng tiêu chí
  const [scores, setScores] = useState<Record<string, number>>({});
  const total = groups.reduce((n, g) => n + g.criteria.length, 0);
  const left = total - Object.keys(scores).length;

  // Bước 2: nhận xét (điền sẵn nếu đã từng đánh giá giảng viên này)
  const [rating, setRating] = useState(mine?.rating ?? 0);
  const [difficulty, setDifficulty] = useState(mine?.difficulty ?? 0);
  const [would, setWould] = useState<'' | 'yes' | 'no'>(
    mine?.would_take_again == null ? '' : mine.would_take_again ? 'yes' : 'no',
  );
  const [picked, setPicked] = useState<string[]>(mine?.tag_ids ?? []);
  const [comment, setComment] = useState(mine?.comment ?? '');

  function go(next: 1 | 2) {
    setStep(next);
    top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  let n = 0; // STT chạy liên tục qua các nhóm: 01, 02, ...

  return (
    <form action={action} className="flow-form">
      <div ref={top} />
      <input type="hidden" name="lecturerId" value={lecturer.id} />
      <input type="hidden" name="subjectId" value={reviewSubjectId ?? ''} />
      <input type="hidden" name="assignmentId" value={hasForm ? assignmentId! : ''} />
      <input type="hidden" name="rating" value={rating || ''} />
      <input type="hidden" name="difficulty" value={difficulty || ''} />
      <input type="hidden" name="wouldTakeAgain" value={would} />
      {picked.map((id) => <input key={id} type="hidden" name="tags" value={id} />)}

      {/* ---------- BƯỚC 1: Figma trang 6 ---------- */}
      {hasForm && (
        <section hidden={step !== 1}>
          <p className="flow-kicker">{t.flow.current}</p>
          <ReflectHero lecturer={lecturer} subject={subject} t={t} />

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
                    const no = String(n).padStart(2, '0');
                    return (
                      <div key={c.id} className="crit-row" role="radiogroup" aria-labelledby={`c-${c.id}`}>
                        <span className="crit-no">{no}</span>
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
          {state.error && state.step === 1 && <p className="form-error" role="alert">{state.error}</p>}
          <div className="flow-actions">
            <button type="button" className="pill-btn white" disabled={left > 0} onClick={() => go(2)}>
              {t.flow.continue} <ArrowRightIcon />
            </button>
          </div>
        </section>
      )}

      {/* ---------- BƯỚC 2: Figma trang 7 ---------- */}
      <section hidden={step !== 2}>
        <p className="flow-kicker">{t.flow.current}</p>
        <div className="review-sheet">
          <ReflectHero lecturer={lecturer} subject={subject} t={t} compact />
          {note && <p className="form-note">{note}</p>}

          <div className="q-row">
            <span className="q-label" id="q-rate">{t.flow.rate}</span>
            <StarInput value={rating} onChange={setRating} labelledBy="q-rate" />
          </div>
          <div className="q-row">
            <span className="q-label" id="q-diff">{t.flow.diff}</span>
            <div className="q-diff">
              <span className="q-ends" aria-hidden="true">
                <span>{t.flow.easy}</span>
                <span>{t.flow.hard}</span>
              </span>
              <StarInput value={difficulty} onChange={setDifficulty} labelledBy="q-diff" />
            </div>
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
              rows={6}
              maxLength={2000}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={t.flow.commentPlaceholder}
            />
          </div>

          {state.error && state.step !== 1 && <p className="form-error" role="alert">{state.error}</p>}
          <p className="form-note">🔒 {t.form.note}</p>

          <div className="flow-actions">
            {hasForm && (
              <button type="button" className="pill-btn ghost" onClick={() => go(1)}>
                <ArrowLeftIcon /> {t.flow.backToForm}
              </button>
            )}
            <button type="submit" className="pill-btn white" disabled={pending || !rating || !difficulty}>
              {pending ? t.flow.saving : t.flow.done} <CheckIcon />
            </button>
          </div>
        </div>
      </section>
    </form>
  );
}

// 5 ngôi sao vàng bấm được (dùng cho cả điểm và độ khó)
function StarInput({ value, onChange, labelledBy }: { value: number; onChange: (n: number) => void; labelledBy: string }) {
  const { t } = useT();
  return (
    <span className="star-input" role="radiogroup" aria-labelledby={labelledBy}>
      {LEVELS.map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={value === l}
          aria-label={plural(t.flow.stars, l)}
          className={l <= value ? 'on' : ''}
          onClick={() => onChange(l)}
        >
          ★
        </button>
      ))}
    </span>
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
