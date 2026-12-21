import type { Metadata } from 'next';
import Link from 'next/link';
import Header from '@/components/Header';
import BackLink from '@/components/BackLink';
import LecturerCard from '@/components/LecturerCard';
import { ChevronIcon, FilterIcon, SearchIcon } from '@/components/Icons';
import { getSubjects, getTags, listLecturers, PAGE_SIZE } from '@/lib/data';
import { fmt, plural, tagLabel } from '@/i18n/dictionaries';
import { getDict } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.reflect.title };
}

type Params = { q?: string; tag?: string; subject?: string; page?: number };
type Props = { searchParams: Promise<{ q?: string; tag?: string; subject?: string; page?: string }> };

function href(p: Params) {
  const qs = new URLSearchParams();
  if (p.q) qs.set('q', p.q);
  if (p.subject) qs.set('subject', p.subject);
  if (p.tag) qs.set('tag', p.tag);
  if (p.page && p.page > 1) qs.set('page', String(p.page));
  const s = qs.toString();
  return s ? `/reflect?${s}` : '/reflect';
}

// Figma trang 3: ô tìm kiếm màu bạc hà + nút lọc (Subjects ⌄ / Traits >), rồi lưới thẻ giảng viên 3 cột.
export default async function Reflect({ searchParams }: Props) {
  const [sp, { t }] = await Promise.all([searchParams, getDict()]);
  const q = (sp.q ?? '').trim().slice(0, 100);
  const page = Math.max(1, parseInt(sp.page ?? '1', 10) || 1);

  const [tags, subjects] = await Promise.all([getTags(), getSubjects()]);
  // Chỉ nhận giá trị lọc có thật trong DB, để URL bị sửa tay không đẩy giá trị lạ vào truy vấn
  const tag = tags.find((x) => x.name === sp.tag)?.name ?? '';
  const subject = subjects.find((x) => x.code === sp.subject)?.code ?? '';
  const subjectName = subjects.find((x) => x.code === subject)?.name ?? '';
  // Menu lọc hiện TÊN môn (sắp theo ABC tiếng Việt), URL vẫn dùng mã môn cho ngắn và ổn định
  const byName = [...subjects].sort((a, b) => a.name.localeCompare(b.name, 'vi'));

  const { lecturers, total } = await listLecturers({ q, tag, subject, page });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtering = Boolean(tag || subject);

  return (
    <div className="page">
      <Header />
      <main className="reflect">
        <BackLink href="/" label={t.nav.back} />
        <form className="search-pill" role="search" action="/reflect">
          <button type="submit" className="pill-icon" aria-label={t.reflect.searchButton}>
            <SearchIcon />
          </button>
          <label htmlFor="search" className="visually-hidden">{t.reflect.searchLabel}</label>
          <input id="search" name="q" defaultValue={q} maxLength={100} placeholder={t.reflect.searchPlaceholder} />
          {tag && <input type="hidden" name="tag" value={tag} />}
          {subject && <input type="hidden" name="subject" value={subject} />}

          <details className={`filter${filtering ? ' active' : ''}`} data-autoclose>
            <summary aria-label={t.reflect.filter} title={t.reflect.filter}>
              <FilterIcon />
            </summary>
            <div className="filter-menu">
              {/* name="filter-sub": trình duyệt chỉ mở 1 menu con mỗi lúc */}
              <details name="filter-sub" className="filter-group" open={Boolean(subject)}>
                <summary>{t.reflect.subjects} <ChevronIcon className="chev" /></summary>
                <div className="filter-sub">
                  {byName.map((s) => (
                    <Link
                      key={s.id}
                      href={href({ q, tag, subject: subject === s.code ? '' : s.code })}
                      className={subject === s.code ? 'on' : ''}
                      aria-current={subject === s.code ? 'true' : undefined}
                      title={s.code}
                    >
                      {s.name}
                    </Link>
                  ))}
                </div>
              </details>
              <details name="filter-sub" className="filter-group" open={Boolean(tag) && !subject}>
                <summary>{t.reflect.traits} <ChevronIcon className="chev" /></summary>
                <div className="filter-sub">
                  {tags.map((x) => (
                    <Link
                      key={x.id}
                      href={href({ q, subject, tag: tag === x.name ? '' : x.name })}
                      className={tag === x.name ? 'on' : ''}
                      aria-current={tag === x.name ? 'true' : undefined}
                    >
                      {tagLabel(t, x.name)}
                    </Link>
                  ))}
                </div>
              </details>
              {filtering && <Link href={href({ q })} className="filter-clear">{t.reflect.clearFilter}</Link>}
            </div>
          </details>
        </form>

        {filtering && (
          <p className="results-note">
            {[subjectName, tag && tagLabel(t, tag)].filter(Boolean).map((f) => `#${f}`).join('  ')}
          </p>
        )}

        {lecturers.length === 0 ? (
          <p className="empty">{t.reflect.empty}</p>
        ) : (
          <>
            <p className="visually-hidden" role="status">{plural(t.reflect.count, total)}</p>
            <div className="lgrid">
              {lecturers.map((l) => (
                <LecturerCard key={l.id} lecturer={l} t={t} />
              ))}
            </div>
          </>
        )}

        {pages > 1 && (
          <nav className="pagination" aria-label="Pages">
            {page > 1 && <Link href={href({ q, tag, subject, page: page - 1 })}>{t.reflect.prev}</Link>}
            <span>{fmt(t.reflect.page, { page, pages })}</span>
            {page < pages && <Link href={href({ q, tag, subject, page: page + 1 })}>{t.reflect.next}</Link>}
          </nav>
        )}
      </main>
    </div>
  );
}
