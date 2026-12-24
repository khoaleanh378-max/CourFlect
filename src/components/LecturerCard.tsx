import Link from 'next/link';
import type { LecturerSummary } from '@/lib/types';
import type { Dict } from '@/i18n/dictionaries';
import { fmt, plural } from '@/i18n/dictionaries';
import LecturerPhoto from './LecturerPhoto';
import { ChatIcon, StarIcon, TriangleIcon } from './Icons';

// Figma page 2: major + name on the left, portrait + rating on the right, review count bottom-left.
export default function LecturerCard({ lecturer, t }: { lecturer: LecturerSummary; t: Dict }) {
  return (
    <Link href={`/lecturers/${lecturer.id}`} className="lcard">
      <div className="lcard-text">
        <p className="lcard-major">{lecturer.department ?? '\u00A0'}</p>
        <h3>{lecturer.name}</h3>
      </div>

      <div className="lcard-photo">
        <LecturerPhoto lecturer={lecturer} alt={fmt(t.lecturer.photoAlt, { name: lecturer.name })} />
        <p className="lcard-rating">
          {lecturer.avg_rating != null ? lecturer.avg_rating.toFixed(1) : '–'} <StarIcon />
        </p>
      </div>

      <p className="lcard-meta" aria-label={plural(t.card.reviewsAria, lecturer.review_count)}>
        <TriangleIcon /> <span>{lecturer.review_count}</span> <ChatIcon />
      </p>
    </Link>
  );
}
