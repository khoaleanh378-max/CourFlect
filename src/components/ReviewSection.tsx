import Link from 'next/link';
import type { Lecturer, LecturerStats, MyReview, Review, Subject } from '@/lib/types';
import type { Dict, Locale } from '@/i18n/dictionaries';
import { fmt, plural } from '@/i18n/dictionaries';
import ReviewCard from './ReviewCard';
import { ArrowRightIcon } from './Icons';

// Figma trang 4, cột trái phía dưới: "Reviews  X.x average from Y review(s)", dòng mời đăng nhập
// (hoặc nút bắt đầu đánh giá), rồi khung chứa các thẻ review.
export default function ReviewSection({
  lecturer,
  reflectSubjects,
  stats,
  reviews,
  mine,
  signedIn,
  t,
  locale,
}: {
  lecturer: Lecturer;
  reflectSubjects: Subject[];
  stats: LecturerStats | null;
  reviews: Review[];
  mine: MyReview | null;
  signedIn: boolean;
  t: Dict;
  locale: Locale;
}) {
  const extras: string[] = [];
  if (stats?.avg_difficulty != null) extras.push(fmt(t.lecturer.difficulty, { value: stats.avg_difficulty.toFixed(1) }));
  if (stats?.would_take_again_pct != null) extras.push(fmt(t.lecturer.wouldTakeAgain, { pct: stats.would_take_again_pct }));
  const base = `/lecturers/${lecturer.id}/reflect`;
  // public_reviews chỉ có mã môn → tra tên môn để thẻ review hiện tên thay vì mã
  const subjectNames = new Map([...lecturer.subjects, ...reflectSubjects].map((s) => [s.code, s.name]));

  return (
    <section className="reviews" id="reviews">
      <div className="reviews-head">
        <h2>{t.lecturer.reviews}</h2>
        {stats && stats.review_count > 0 && (
          <p className="reviews-summary">
            {plural(t.lecturer.average, stats.review_count, { avg: stats.avg_rating.toFixed(1) })}
            {extras.length > 0 && ` · ${extras.join(' · ')}`}
          </p>
        )}
      </div>

      {signedIn ? (
        <div className="reflect-cta">
          {/* Mỗi môn 1 nút: luồng đánh giá cần biết môn để tìm phiếu của học kỳ đang mở */}
          {reflectSubjects.length > 0 ? (
            <>
              <span>{mine ? t.lecturer.updateReview : t.flow.chooseSubject}</span>
              {reflectSubjects.map((s) => (
                <Link key={s.id} href={`${base}?subject=${s.id}`} className="pill-btn small">
                  {s.name} <ArrowRightIcon />
                </Link>
              ))}
            </>
          ) : (
            <Link href={base} className="pill-btn small">
              {mine ? t.lecturer.updateReview : t.lecturer.writeReview} <ArrowRightIcon />
            </Link>
          )}
        </div>
      ) : (
        <p className="signin-line">
          <Link href={`/login?next=/lecturers/${lecturer.id}`}><strong>{t.lecturer.signInLead}</strong></Link>
          {t.lecturer.signInRest}
        </p>
      )}

      <div className="review-panel">
        {reviews.length === 0 ? (
          <p className="empty">{t.lecturer.noReviews}</p>
        ) : (
          <ul className="review-list">
            {reviews.map((r) => (
              <ReviewCard key={r.id} review={r} subjectName={subjectNames.get(r.subject_code ?? '')} lecturerId={lecturer.id} signedIn={signedIn} isOwn={mine?.id === r.id} t={t} locale={locale} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
