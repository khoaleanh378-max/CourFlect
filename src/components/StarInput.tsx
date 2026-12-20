// src/components/StarInput.tsx
'use client';

import { useState } from 'react';
import { useT } from '@/i18n/client';
import { plural } from '@/i18n/dictionaries';

const STAR = 'M12 1.5l3.1 6.9 7.4.8-5.5 5 1.6 7.4L12 17.9 5.4 21.6 7 14.2l-5.5-5 7.4-.8z';
const VALUES = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

// 5 ngôi sao chấm được NỬA sao: mỗi sao có 2 vùng bấm (nửa trái = x.5, nửa phải = x).
// Rê chuột qua sẽ xem trước và hiện con số; phím ← → để tăng/giảm 0.5.
export default function StarInput({
  value,
  onChange,
  labelledBy,
  ends,
}: {
  value: number;
  onChange: (n: number) => void;
  labelledBy: string;
  ends?: [string, string]; // nhãn 2 đầu, vd. ["Dễ", "Khó"]
}) {
  const { t } = useT();
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value;

  function onKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(Math.min(5, (value || 0) + 0.5));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(Math.max(0.5, (value || 1) - 0.5));
    }
  }

  return (
    <span className="star-field">
      {ends && <span className="star-end">{ends[0]}</span>}
      <span
        className="star-input"
        role="slider"
        tabIndex={0}
        aria-labelledby={labelledBy}
        aria-valuemin={0.5}
        aria-valuemax={5}
        aria-valuenow={value || undefined}
        aria-valuetext={value ? plural(t.flow.stars, value) : undefined}
        onKeyDown={onKey}
        onMouseLeave={() => setHover(null)}
      >
        {[1, 2, 3, 4, 5].map((i) => {
          const fill = Math.max(0, Math.min(1, shown - (i - 1)));
          return (
            <span key={i} className="star-slot">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} className="star-empty" /></svg>
              <span className="star-fill" style={{ width: `${fill * 100}%` }}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} className="star-full" /></svg>
              </span>
              {/* 2 nửa vô hình để bấm */}
              {[i - 0.5, i].map((v) => (
                <button
                  key={v}
                  type="button"
                  tabIndex={-1}
                  className={v % 1 ? 'half left' : 'half right'}
                  aria-label={plural(t.flow.stars, v)}
                  onMouseEnter={() => setHover(v)}
                  onFocus={() => setHover(v)}
                  onClick={() => onChange(v)}
                />
              ))}
            </span>
          );
        })}
      </span>
      {ends && <span className="star-end">{ends[1]}</span>}
      {/* Con số hiện khi rê chuột (hoặc số đã chọn) */}
      <output className={`star-value${hover != null ? ' preview' : ''}`} aria-hidden="true">
        {shown ? shown.toFixed(1) : '–'}
      </output>
    </span>
  );
}

export { VALUES as HALF_STEPS };
