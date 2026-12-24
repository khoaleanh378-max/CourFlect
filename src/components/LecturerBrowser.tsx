// src/components/LecturerBrowser.tsx
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import LecturerCard from './LecturerCard';
import { ChevronIcon, FilterIcon, SearchIcon } from './Icons';
import { useT } from '@/i18n/client';
import { fmt, plural, tagLabel } from '@/i18n/dictionaries';
import type { DirectoryEntry, Subject, Tag } from '@/lib/types';

const PAGE_SIZE = 12;

type GroupKey = 'subject' | 'tag'; // cũng là tên tham số trên URL: /reflect?subject=MÃ&subject=MÃ&tag=Tên
type Picked = Record<GroupKey, string[]>;

// Môn: dạy ÍT NHẤT 1 môn đã chọn. Đặc điểm: có ĐỦ mọi đặc điểm đã chọn. Chữ gõ: chứa nguyên cụm.
function matches(l: DirectoryEntry, text: string, picked: Picked) {
  return (
    (picked.subject.length === 0 || picked.subject.some((code) => l.subjectCodes.includes(code))) &&
    picked.tag.every((name) => l.traits.includes(name)) &&
    l.search.includes(text)
  );
}

// Figma trang 3: ô tìm kiếm + bộ lọc (Môn học ⌄ / Đặc điểm ›) + lưới thẻ giảng viên.
// Danh sách đã có sẵn trong trình duyệt nên lọc ngay tại chỗ, không gọi server mỗi lần bấm.
export default function LecturerBrowser({
  lecturers,
  subjects,
  tags,
}: {
  lecturers: DirectoryEntry[];
  subjects: Subject[];
  tags: Tag[];
}) {
  const { t } = useT();
  const params = useSearchParams();

  const groups = useMemo(
    () => [
      { key: 'subject' as const, label: t.reflect.subjects, options: subjects.map((s) => ({ value: s.code, label: s.name })) },
      { key: 'tag' as const, label: t.reflect.traits, options: tags.map((x) => ({ value: x.name, label: tagLabel(t, x.name) })) },
    ],
    [subjects, tags, t],
  );

  // Trạng thái ban đầu lấy từ URL; chỉ nhận môn/đặc điểm có thật để URL bị sửa tay không gây lỗi
  const [text, setText] = useState(() => (params.get('q') ?? '').slice(0, 100));
  const [picked, setPicked] = useState<Picked>(() => {
    const read = (key: GroupKey, valid: string[]) =>
      [...new Set(params.getAll(key).map((v) => v.trim()))].filter((v) => valid.includes(v));
    return { subject: read('subject', subjects.map((s) => s.code)), tag: read('tag', tags.map((x) => x.name)) };
  });
  const [page, setPage] = useState(() => Math.max(1, parseInt(params.get('page') ?? '1', 10) || 1));

  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState<GroupKey | null>('subject'); // mở bộ lọc là thấy ngay danh sách môn
  const [typing, setTyping] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  const term = text.trim();
  const found = useMemo(() => {
    const needle = term.normalize('NFC').toLowerCase();
    return lecturers.filter((l) => matches(l, needle, picked));
  }, [lecturers, term, picked]);
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const current = Math.min(page, pages);

  const chips = groups.flatMap((g) =>
    picked[g.key].map((value) => ({ key: g.key, value, label: g.options.find((o) => o.value === value)?.label ?? value })),
  );

  const query = useMemo(() => {
    const qs = new URLSearchParams();
    if (term) qs.set('q', term);
    picked.subject.forEach((v) => qs.append('subject', v));
    picked.tag.forEach((v) => qs.append('tag', v));
    if (current > 1) qs.set('page', String(current));
    return qs.toString();
  }, [term, picked, current]);

  // Ghi bộ lọc lên URL bằng History API: không gọi server, mà gửi link cho bạn hay bấm Back từ trang giảng viên
  // vẫn còn bộ lọc. Đang gõ thì chờ ngừng tay 400ms; rời ô gõ (typing = false) thì ghi ngay.
  useEffect(() => {
    const write = () => {
      if (new URLSearchParams(window.location.search).toString() === query) return;
      window.history.replaceState(null, '', query ? `/reflect?${query}` : '/reflect');
    };
    if (!typing) return write();
    const timer = setTimeout(write, 400);
    return () => clearTimeout(timer);
  }, [query, typing]);

  // Esc đóng bộ lọc, trả focus về nút phễu cho người dùng bàn phím
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  function toggle(key: GroupKey, value: string) {
    setPage(1);
    setPicked((p) => ({ ...p, [key]: p[key].includes(value) ? p[key].filter((v) => v !== value) : [...p[key], value] }));
  }

  function goTo(n: number) {
    setPage(n);
    window.scrollTo({ top: 0 });
  }

  return (
    <>
      {/* Lớp mờ phủ cả trang khi đang lọc; bấm vào đó là đóng bộ lọc */}
      {open && <div className="filter-backdrop" aria-hidden="true" onClick={() => setOpen(false)} />}

      <form
        className={`search-pill${open ? ' open' : ''}`}
        role="search"
        action="/reflect"
        onSubmit={(e) => {
          e.preventDefault(); // đã lọc sẵn theo từng chữ gõ, Enter chỉ cần đóng bộ lọc
          setTyping(false);
          setOpen(false);
        }}
        // Bấm Tab đi ra khỏi ô tìm kiếm → đóng bộ lọc, không để focus chạy vào phần đang bị làm mờ
        onBlur={(e) => {
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
        }}
      >
        <button type="submit" className="pill-icon" aria-label={t.reflect.searchButton}>
          <SearchIcon />
        </button>

        <label htmlFor="search" className="visually-hidden">{t.reflect.searchLabel}</label>
        <ul className={`search-tags${chips.length > 0 ? ' has-tags' : ''}`}>
          {chips.map((c) => (
            <li key={`${c.key}:${c.value}`} className="search-tag">
              {c.label}
              <button type="button" aria-label={fmt(t.flow.removeTrait, { name: c.label })} onClick={() => toggle(c.key, c.value)}>
                ×
              </button>
              {/* Trang chưa tải xong JS mà đã nhấn Enter thì form vẫn gửi kèm thẻ lọc */}
              <input type="hidden" name={c.key} value={c.value} />
            </li>
          ))}
          <li className="search-typing">
            <input
              id="search"
              name="q"
              value={text}
              maxLength={100}
              autoComplete="off"
              placeholder={chips.length > 0 ? t.reflect.searchMore : t.reflect.searchPlaceholder}
              onChange={(e) => {
                setText(e.target.value);
                setPage(1);
                setTyping(true);
              }}
              onBlur={() => setTyping(false)}
              onKeyDown={(e) => {
                const last = chips.at(-1);
                if (e.key === 'Backspace' && !text && last) toggle(last.key, last.value); // ô trống: xoá thẻ cuối
              }}
            />
          </li>
        </ul>

        <button
          ref={toggleRef}
          type="button"
          className={`pill-icon filter-toggle${chips.length > 0 ? ' active' : ''}`}
          aria-label={t.reflect.filter}
          title={t.reflect.filter}
          aria-expanded={open}
          aria-controls="filter-menu"
          onClick={() => setOpen(!open)}
        >
          <FilterIcon />
        </button>

        {open && (
          <div className="filter-menu" id="filter-menu">
            {groups.map((g) => (
              <div key={g.key} className="filter-group">
                <button type="button" aria-expanded={group === g.key} onClick={() => setGroup(group === g.key ? null : g.key)}>
                  <span>{g.label}{picked[g.key].length > 0 && ` (${picked[g.key].length})`}</span>
                  <ChevronIcon className="chev" />
                </button>
                {group === g.key && (
                  <div className="filter-sub" role="group" aria-label={g.label}>
                    {g.options.map((o) => (
                      <label key={o.value}>
                        <input type="checkbox" checked={picked[g.key].includes(o.value)} onChange={() => toggle(g.key, o.value)} />
                        {o.label}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {chips.length > 0 && (
              <button type="button" className="filter-clear" onClick={() => { setPage(1); setPicked({ subject: [], tag: [] }); }}>
                {t.reflect.clearFilter}
              </button>
            )}
            <button type="button" className="filter-done" onClick={() => setOpen(false)}>
              {plural(t.reflect.show, found.length)}
            </button>
          </div>
        )}
      </form>

      <p className="visually-hidden" role="status">{plural(t.reflect.count, found.length)}</p>
      {found.length === 0 ? (
        <p className="empty">{t.reflect.empty}</p>
      ) : (
        <div className="lgrid">
          {found.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map((l) => (
            <LecturerCard key={l.id} lecturer={l} t={t} />
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav className="pagination" aria-label="Pages">
          {current > 1 && <button type="button" className="link-btn" onClick={() => goTo(current - 1)}>{t.reflect.prev}</button>}
          <span>{fmt(t.reflect.page, { page: current, pages })}</span>
          {current < pages && <button type="button" className="link-btn" onClick={() => goTo(current + 1)}>{t.reflect.next}</button>}
        </nav>
      )}
    </>
  );
}
