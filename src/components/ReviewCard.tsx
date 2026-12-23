import type { Review } from '@/lib/types';
import type { Dict, Locale } from '@/i18n/dictionaries';
import { fmt, tagLabel } from '@/i18n/dictionaries';
import { timeAgo } from '@/lib/time';
import VoteButtons from './VoteButtons';
import ShareButton from './ShareButton';
import ReportButton from './ReportButton';

// Figma trang 4: ô RATE (trắng) và DIFF (xám) bên trái; tên ẩn danh + "would (not) take this lecturer again";
// thời gian góc trên phải; nội dung; tag dạng viên thuốc; bình chọn ↓ ### ↑ góc dưới phải.
export default function ReviewCard({
  review,
  lecturerId,
  signedIn,
  isOwn,
  subjectName,
  t,
  locale,
}: {
  review: Review;
  lecturerId: string;
  signedIn: boolean;
  isOwn: boolean;
  subjectName?: string; // tên môn; không có thì dùng mã
  t: Dict;
  locale: Locale;
}) {
  // Số giả lấy từ id review: ổn định nhưng không suy ra được người viết.
  const anon = String(parseInt(review.id.slice(0, 4), 16) % 10000).padStart(4, '0');
  const tags = [...(review.subject_code ? [subjectName ?? review.subject_code] : []), ...review.tag_names.map((n) => tagLabel(t, n))];

  return (
    <li className="rcard" id={`review-${review.id}`}>
      <div className="rcard-badges">
        <div className="rbadge rate">
          <b>{Number(review.rating).toFixed(1)}</b>
          <span>{t.card.rate}</span>
        </div>
        <div className="rbadge diff">
          <b>{review.difficulty != null ? Number(review.difficulty).toFixed(1) : '–'}</b>
          <span>{t.card.diff}</span>
        </div>
      </div>

      <div className="rcard-body">
        <time className="rcard-time" dateTime={review.created_at}>{timeAgo(review.created_at, locale)}</time>
        <p className="rcard-head">
          <strong>{isOwn ? t.card.yours : fmt(t.card.anon, { n: anon })}</strong>
          {review.would_take_again != null && <span> {review.would_take_again ? t.card.again : t.card.notAgain}</span>}
        </p>

        <p className={`rcard-text${review.comment ? '' : ' muted'}`}>{review.comment ?? t.card.noComment}</p>

        <div className="rcard-foot">
          {tags.length > 0 && (
            <ul className="rcard-tags">
              {tags.map((x) => <li key={x}>{x}</li>)}
            </ul>
          )}
          <span className="spacer" />
          {!isOwn && <ReportButton reviewId={review.id} lecturerId={lecturerId} signedIn={signedIn} />}
          <ShareButton reviewId={review.id} />
          <VoteButtons
            reviewId={review.id}
            lecturerId={lecturerId}
            score={review.score}
            myVote={review.my_vote}
            signedIn={signedIn}
            disabled={isOwn}
          />
        </div>
      </div>
    </li>
  );
}
