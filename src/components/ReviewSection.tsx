import Link from 'next/link';
import type { Lecturer, LecturerStats, MyReview, Review, Tag } from '@/lib/types';
import type { Dict, Locale } from '@/i18n/dictionaries';
import { fmt, plural } from '@/i18n/dictionaries';
import ReviewCard from './ReviewCard';
import ReviewForm from './ReviewForm';

export default function ReviewSection({
  lecturer,
  stats,
  reviews,
  mine,
  tags,
  signedIn,
  t,
  locale,
}: {
  lecturer: Lecturer;
  stats: LecturerStats | null;
  reviews: Review[];
  mine: MyReview | null;
  tags: Tag[];
  signedIn: boolean;
  t: Dict;
  locale: Locale;
}) {
  const extras: string[] = [];
  if (stats?.avg_difficulty != null) extras.push(fmt(t.lecturer.difficulty, { value: stats.avg_difficulty.toFixed(1) }));
  if (stats?.would_take_again_pct != null) extras.push(fmt(t.lecturer.wouldTakeAgain, { pct: stats.would_take_again_pct }));

  return (
    <section className="reviews">
      <div className="reviews-head">
        <h2>{t.lecturer.reviews}</h2>
        {stats && stats.review_count > 0 && (
          <p className="reviews-summary">
            {plural(t.lecturer.average, stats.review_count, { avg: stats.avg_rating.toFixed(1) })}
            {extras.length > 0 && ` · ${extras.join(' · ')}`}
          </p>
        )}
      </div>

      <div id="write-review" className="write-review">
        {signedIn ? (
          <>
            <h3>{mine ? t.lecturer.updateReview : t.lecturer.writeReview}</h3>
            <ReviewForm lecturerId={lecturer.id} subjects={lecturer.subjects} tags={tags} mine={mine} />
          </>
        ) : (
          <p className="signin-line">
            <Link href={`/login?next=/lecturers/${lecturer.id}`}><strong>{t.lecturer.signInLead}</strong></Link>
            {t.lecturer.signInRest}
          </p>
        )}
      </div>

      <div className="review-panel">
        {reviews.length === 0 ? (
          <p className="empty">{t.lecturer.noReviews}</p>
        ) : (
          <ul className="review-list">
            {reviews.map((r) => (
              <ReviewCard key={r.id} review={r} lecturerId={lecturer.id} signedIn={signedIn} isOwn={mine?.id === r.id} t={t} locale={locale} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
