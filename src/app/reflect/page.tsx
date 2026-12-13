import type { Metadata } from 'next';
import Link from 'next/link';
import Header from '@/components/Header';
import LecturerCard from '@/components/LecturerCard';
import { CaretIcon, FilterIcon, SearchIcon } from '@/components/Icons';
import { getTags, listLecturers, PAGE_SIZE } from '@/lib/data';
import { fmt, plural, tagLabel } from '@/i18n/dictionaries';
import { getDict } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.reflect.title };
}

type Props = { searchParams: Promise<{ q?: string; tag?: string; page?: string }> };

function href(params: { q?: string; tag?: string; page?: number }) {
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.tag) qs.set('tag', params.tag);
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  const s = qs.toString();
  return s ? `/reflect?${s}` : '/reflect';
}

// Figma page 2: search pill with a filter dropdown, then a grid of lecturer cards.
export default async function Reflect({ searchParams }: Props) {
  const [sp, { t }] = await Promise.all([searchParams, getDict()]);
  const q = (sp.q ?? '').trim().slice(0, 100);
  const page = Math.max(1, parseInt(sp.page ?? '1', 10) || 1);

  const tags = await getTags();
  // Only accept tags that exist, so a hand-edited URL can't send odd values to the query.
  const tag = tags.find((x) => x.name === sp.tag)?.name ?? '';

  const { lecturers, total } = await listLecturers({ q, tag, page });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="page">
      <Header />
      <main className="reflect">
        <form className="search-pill" role="search" action="/reflect">
          <button type="submit" className="pill-icon" aria-label={t.reflect.searchButton}>
            <SearchIcon />
          </button>
          <label htmlFor="search" className="visually-hidden">{t.reflect.searchLabel}</label>
          <input id="search" name="q" defaultValue={q} maxLength={100} placeholder={t.reflect.searchPlaceholder} />
          {tag && <input type="hidden" name="tag" value={tag} />}

          {tags.length > 0 && (
            <details className="filter">
              <summary aria-label={t.reflect.filter} title={t.reflect.filter}>
                <FilterIcon />
                <CaretIcon />
              </summary>
              <div className="filter-panel">
                {tags.map((x) => (
                  <Link key={x.id} href={href({ q, tag: tag === x.name ? '' : x.name })} className={tag === x.name ? 'on' : ''} aria-current={tag === x.name ? 'true' : undefined}>
                    {tagLabel(t, x.name)}
                  </Link>
                ))}
                {tag && <Link href={href({ q })} className="clear">{t.reflect.clearFilter}</Link>}
              </div>
            </details>
          )}
        </form>

        {lecturers.length === 0 ? (
          <p className="empty">{t.reflect.empty}</p>
        ) : (
          <>
            <p className="results-note">{plural(t.reflect.count, total)}</p>
            <div className="lgrid">
              {lecturers.map((l) => (
                <LecturerCard key={l.id} lecturer={l} t={t} />
              ))}
            </div>
          </>
        )}

        {pages > 1 && (
          <nav className="pagination" aria-label="Pages">
            {page > 1 && <Link href={href({ q, tag, page: page - 1 })}>{t.reflect.prev}</Link>}
            <span>{fmt(t.reflect.page, { page, pages })}</span>
            {page < pages && <Link href={href({ q, tag, page: page + 1 })}>{t.reflect.next}</Link>}
          </nav>
        )}
      </main>
    </div>
  );
}
