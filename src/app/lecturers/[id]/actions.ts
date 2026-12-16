'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { z } from 'zod';
import { analyzeReview } from '@/lib/sentiment';
import { createClient, getCurrentUser } from '@/lib/supabase/server';
import { getDict } from '@/i18n/server';
import type { Dict } from '@/i18n/dictionaries';

export type ReviewState = { ok?: boolean; error?: string };

// Messages are built per request so they come out in the visitor's language.
const reviewSchema = (t: Dict) =>
  z.object({
    lecturerId: z.string().uuid(t.errors.lecturerMissing),
    rating: z.coerce.number().int(t.errors.rating).min(1, t.errors.rating).max(5, t.errors.rating),
    difficulty: z.coerce.number().int(t.errors.difficulty).min(1, t.errors.difficulty).max(5, t.errors.difficulty),
    wouldTakeAgain: z.enum(['yes', 'no', '']).transform((v) => (v === '' ? null : v === 'yes')),
    subjectId: z.union([z.string().uuid(), z.literal('')]).transform((v) => v || null),
    tags: z.array(z.string().uuid()).max(5, t.errors.tooManyTraits),
    comment: z.string().trim().max(2000, t.errors.comment),
  });

// Row-level security and the database functions make the final decision; this maps their errors.
function dbMessage(t: Dict, error: { code?: string; message: string }, fallback: string) {
  if (error.code === '42501') return t.errors.notAllowed;
  if (error.code === 'P0001') {
    // The database raises these in English; map the known ones to the visitor's language.
    if (error.message.startsWith('Choose up to 5 traits')) return t.errors.tooManyTraits;
    if (error.message.startsWith('Pick a subject')) return t.errors.wrongSubject;
    if (error.message.startsWith('You are posting too fast')) return t.errors.tooFast;
    return error.message;
  }
  if (error.code === '23503') return t.errors.missingItem;
  console.error(error);
  return fallback;
}

export async function submitReview(_prev: ReviewState, formData: FormData): Promise<ReviewState> {
  const { t } = await getDict();
  const parsed = reviewSchema(t).safeParse({
    lecturerId: formData.get('lecturerId'),
    rating: formData.get('rating'),
    difficulty: formData.get('difficulty'),
    wouldTakeAgain: formData.get('wouldTakeAgain') ?? '',
    subjectId: formData.get('subjectId') ?? '',
    tags: formData.getAll('tags').map(String),
    comment: formData.get('comment') ?? '',
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const user = await getCurrentUser();
  if (!user) return { error: t.errors.signInToReview };

  const v = parsed.data;
  const supabase = await createClient();
  const { data: reviewId, error } = await supabase.rpc('submit_review', {
    p_lecturer: v.lecturerId,
    p_rating: v.rating,
    p_difficulty: v.difficulty,
    p_would_take_again: v.wouldTakeAgain,
    p_subject: v.subjectId,
    p_comment: v.comment,
    p_tags: v.tags,
  });
  if (error) return { error: dbMessage(t, error, t.errors.saveFailed) };

  // PhoBERT chạy SAU khi đã trả trang cho sinh viên: AI chậm hay lỗi không làm hỏng việc gửi review.
  if (typeof reviewId === 'string' && process.env.PHOBERT_API_URL) {
    after(() => analyzeReview(reviewId));
  }

  revalidatePath(`/lecturers/${v.lecturerId}`);
  return { ok: true };
}

// value: 1 = up, -1 = down, 0 = remove vote
export async function voteReview(reviewId: string, lecturerId: string, value: number): Promise<{ error?: string }> {
  const { t } = await getDict();
  if (!z.string().uuid().safeParse(reviewId).success || ![-1, 0, 1].includes(value)) {
    return { error: t.errors.voteInvalid };
  }
  const user = await getCurrentUser();
  if (!user) return { error: t.errors.voteSignIn };

  const supabase = await createClient();
  const { error } = await supabase.rpc('vote_review', { p_review: reviewId, p_value: value });
  if (error) {
    if (error.code === '42501') return { error: t.errors.voteDenied };
    return { error: dbMessage(t, error, t.errors.voteFailed) };
  }
  return {};
}

export async function reportReview(reviewId: string): Promise<{ error?: string }> {
  const { t } = await getDict();
  if (!z.string().uuid().safeParse(reviewId).success) return { error: t.errors.reportInvalid };
  const user = await getCurrentUser();
  if (!user) return { error: t.errors.reportSignIn };

  const supabase = await createClient();
  const { error } = await supabase.from('review_reports').insert({ review_id: reviewId, user_id: user.id });
  if (error && error.code !== '23505') {
    return { error: dbMessage(t, error, t.errors.reportFailed) }; // 23505 = already reported
  }
  return {};
}
