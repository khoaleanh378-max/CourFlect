import Link from 'next/link';
import type { Lecturer } from '@/lib/types';
import type { Dict } from '@/i18n/dictionaries';
import { fmt, tagLabel } from '@/i18n/dictionaries';
import Stars from './Stars';
import LecturerPhoto from './LecturerPhoto';
import { ArrowLeftIcon } from './Icons';

// Figma page 3, top part. Each piece sits in a named grid area (see .lecturer-grid in globals.css).
export function LecturerTop({ lecturer, t }: { lecturer: Lecturer; t: Dict }) {
  const label =
    lecturer.avg_rating == null
      ? t.lecturer.noRatings
      : fmt(t.lecturer.ratedOutOf, { rating: lecturer.avg_rating });
  return (
    <section className="l-top">
      <Link href="/reflect" className="back-link"><ArrowLeftIcon /> {t.nav.back}</Link>
      <div className="l-title">
        <h1>{lecturer.name}</h1>
        <Stars rating={lecturer.avg_rating} label={label} size="lg" />
      </div>
      {lecturer.tags.length > 0 && (
        <ul className="l-tags">
          {lecturer.tags.map((tag) => (
            <li key={tag.id}>
              <Link href={`/reflect?tag=${encodeURIComponent(tag.name)}`}>{tagLabel(t, tag.name)}</Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function LecturerImage({ lecturer, t }: { lecturer: Lecturer; t: Dict }) {
  return (
    <div className="l-photo-box">
      <LecturerPhoto
        lecturer={lecturer}
        alt={fmt(t.lecturer.photoAlt, { name: lecturer.name })}
        className="l-photo"
      />
    </div>
  );
}

export function SubjectsBox({ lecturer, t }: { lecturer: Lecturer; t: Dict }) {
  return (
    <section className="subjects-box" aria-labelledby="subjects-h">
      <h2 id="subjects-h" className="visually-hidden">{t.lecturer.subjectsHeading}</h2>
      {lecturer.subjects.length > 0 ? (
        <ul>
          {lecturer.subjects.map((s) => (
            <li key={s.id}>{s.code} {s.name}</li>
          ))}
        </ul>
      ) : (
        <p>{t.lecturer.noSubjects}</p>
      )}
    </section>
  );
}

// "You might also know…" column
export function SimilarList({ similar, t }: { similar: Lecturer[]; t: Dict }) {
  if (similar.length === 0) return null;
  return (
    <aside className="similar" aria-labelledby="similar-h">
      <h2 id="similar-h">{t.lecturer.similar}</h2>
      {similar.map((l) => (
        <Link key={l.id} href={`/lecturers/${l.id}`} className="scard">
          <div className="scard-photo">
            <LecturerPhoto lecturer={l} alt={fmt(t.lecturer.photoAlt, { name: l.name })} />
            <p>{l.avg_rating != null ? l.avg_rating.toFixed(1) : '–'} <span className="star-glyph" aria-hidden="true">★</span></p>
          </div>
          <div>
            <p className="scard-name">{l.name}</p>
            {l.department && <p className="scard-major">{l.department}</p>}
          </div>
        </Link>
      ))}
    </aside>
  );
}
