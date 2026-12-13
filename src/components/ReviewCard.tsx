import type { Review } from '@/lib/types';
import type { Dict, Locale } from '@/i18n/dictionaries';
import { fmt, tagLabel } from '@/i18n/dictionaries';
import { timeAgo } from '@/lib/time';
import VoteButtons from './VoteButtons';
import ShareButton from './ShareButton';
import ReportButton from './ReportButton';

// Figma page 3: RATE / DIFF badges on the left, name + "would (not) take again", review, #tags, votes.
export default function ReviewCard({
  review,
  lecturerId,
  signedIn,
  isOwn,
  t,
  locale,
}: {
  review: Review;
  lecturerId: string;
  signedIn: boolean;
  isOwn: boolean;
  t: Dict;
  locale: Locale;
}) {
  // A stable pseudo-number from the review id: it can't identify the author.
  const anon = String(parseInt(review.id.slice(0, 4), 16) % 10000).padStart(4, '0');
  const hashtags = [
    ...(review.subject_code ? [review.subject_code] : []),
    ...review.tag_names.map((n) => tagLabel(t, n)),
  ];

  return (
    <li className="rcard" id={`review-${review.id}`}>
      <div className="rcard-badges">
        <div className="rbadge rate">
          <b>{review.rating}</b>
          <span>{t.card.rate}</span>
        </div>
        <div className="rbadge diff">
          <b>{review.difficulty ?? '–'}</b>
          <span>{t.card.diff}</span>
        </div>
      </div>

      <div className="rcard-body">
        <p className="rcard-head">
          <strong>{isOwn ? t.card.yours : fmt(t.card.anon, { n: anon })}</strong>
          {review.would_take_again != null && (
            <span> {review.would_take_again ? t.card.again : t.card.notAgain}</span>
          )}
        </p>

        <p className={`rcard-text${review.comment ? '' : ' muted'}`}>
          {review.comment ?? t.card.noComment}
        </p>

        {hashtags.length > 0 && (
          <p className="rcard-tags">{hashtags.map((h) => `#${h}`).join('  ')}</p>
        )}

        <div className="rcard-foot">
          <time dateTime={review.created_at}>{timeAgo(review.created_at, locale)}</time>
          {!isOwn && <ReportButton reviewId={review.id} lecturerId={lecturerId} signedIn={signedIn} />}
          <ShareButton reviewId={review.id} />
          <span className="spacer" />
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
