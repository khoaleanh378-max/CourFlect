// src/app/lecturers/[id]/reflect/actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { z } from 'zod';
import { analyzeReview } from '@/lib/sentiment';
import { createClient, getCurrentUser } from '@/lib/supabase/server';
import { getDict } from '@/i18n/server';
import type { Dict } from '@/i18n/dictionaries';

export type FormState = { error?: string };

const uuid = z.string().uuid();

// ---------- 1) PHIẾU ĐÁNH GIÁ (ẩn danh) ----------
// Gửi riêng, không kèm bình luận: hàm SQL submit_evaluation ghi "ai đã chấm" vào evaluation_participations
// và điểm vào evaluations (không có user_id). Gửi xong chuyển sang phần nhận xét (không bắt buộc).
export async function submitEvaluation(_prev: FormState, formData: FormData): Promise<FormState> {
  const { t } = await getDict();
  const lecturerId = String(formData.get('lecturerId') ?? '');
  const subjectId = String(formData.get('subjectId') ?? '');
  const assignmentId = String(formData.get('assignmentId') ?? '');
  if (![lecturerId, subjectId, assignmentId].every((v) => uuid.safeParse(v).success)) {
    return { error: t.evaluate.invalid };
  }

  // Gom các ô "score_<criterion_id>" thành { criterion_id: điểm }
  const scores: Record<string, number> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith('score_')) scores[key.slice(6)] = Number(value);
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('submit_evaluation', {
    p_assignment_id: assignmentId,
    p_scores: scores,
    p_comment: '',
  });
  if (error && !error.message.includes('đã đánh giá')) {
    if (error.message.includes('không học lớp')) return { error: t.evaluate.notEnrolled };
    if (error.code === '42501') return { error: t.evaluate.notStudent };
    if (error.message.includes('Học kỳ')) return { error: t.evaluate.closed };
    if (error.message.includes('không hợp lệ')) return { error: t.evaluate.invalid };
    console.error(error);
    return { error: t.evaluate.failed };
  }

  revalidatePath('/me');
  redirect(`/lecturers/${lecturerId}/reflect?subject=${subjectId}&sent=1`);
}

// ---------- 2) NHẬN XÉT (sao, độ khó, học lại, đặc điểm, bình luận) ----------
// Điểm cho phép nửa sao: 0.5, 1, 1.5 ... 5 (cần chạy db/003_half_stars.sql để cột nhận số lẻ).
const half = (msg: string) =>
  z.coerce.number().min(0.5, msg).max(5, msg).refine((n) => Number.isInteger(n * 2), msg);

const reviewSchema = (t: Dict) =>
  z.object({
    lecturerId: z.string().uuid(t.errors.lecturerMissing),
    subjectId: z.union([z.string().uuid(), z.literal('')]).transform((v) => v || null),
    rating: half(t.errors.rating),
    difficulty: half(t.errors.difficulty),
    wouldTakeAgain: z.enum(['yes', 'no', '']).transform((v) => (v === '' ? null : v === 'yes')),
    tags: z.array(z.string().uuid()).max(5, t.errors.tooManyTraits),
    comment: z.string().trim().max(2000, t.errors.comment),
  });

function reviewError(t: Dict, error: { code?: string; message: string }) {
  // RLS từ chối: chưa học môn này với giảng viên (has_studied) hoặc email không phải của trường
  if (error.code === '42501') return t.errors.notTaken;
  if (error.message.startsWith('Choose up to 5 traits')) return t.errors.tooManyTraits;
  if (error.message.startsWith('Pick a subject')) return t.errors.wrongSubject;
  if (error.message.startsWith('You are posting too fast')) return t.errors.tooFast;
  if (error.code === '23503') return t.errors.missingItem;
  // Cột còn là integer (chưa chạy db/003) mà người dùng chọn nửa sao
  if (error.code === '22P02' || error.code === 'PGRST202') return t.errors.halfStars;
  console.error(error);
  return t.errors.saveFailed;
}

// Lưu nhận xét rồi mới gọi PhoBERT ở nền (after): AI chậm hay lỗi không ảnh hưởng việc gửi.
export async function submitReview(_prev: FormState, formData: FormData): Promise<FormState> {
  const { t } = await getDict();
  const parsed = reviewSchema(t).safeParse({
    lecturerId: formData.get('lecturerId'),
    subjectId: formData.get('subjectId') ?? '',
    rating: formData.get('rating'),
    difficulty: formData.get('difficulty'),
    wouldTakeAgain: formData.get('wouldTakeAgain') ?? '',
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
  if (error) return { error: reviewError(t, error) };

  if (typeof reviewId === 'string' && process.env.PHOBERT_API_URL) {
    after(() => analyzeReview(reviewId));
  }

  revalidatePath(`/lecturers/${v.lecturerId}`);
  revalidatePath('/me');
  redirect(`/lecturers/${v.lecturerId}?sent=1#reviews`);
}

// ---------- 3) GỘP: phiếu đánh giá (bước 1) + nhận xét (bước 2) trong 1 form ----------
export type ReflectState = { error?: string; step?: 1 | 2 };

export async function submitReflection(_prev: ReflectState, formData: FormData): Promise<ReflectState> {
  const { t } = await getDict();

  // Kiểm tra nhận xét trước để không ghi phiếu khi bước 2 còn sai
  const parsed = reviewSchema(t).safeParse({
    lecturerId: formData.get('lecturerId'),
    subjectId: formData.get('subjectId') ?? '',
    rating: formData.get('rating'),
    difficulty: formData.get('difficulty'),
    wouldTakeAgain: formData.get('wouldTakeAgain') ?? '',
    tags: formData.getAll('tags').map(String),
    comment: formData.get('comment') ?? '',
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message, step: 2 };

  const user = await getCurrentUser();
  if (!user) return { error: t.errors.signInToReview, step: 2 };

  const v = parsed.data;
  const supabase = await createClient();

  // Bước 1: phiếu đánh giá ẩn danh (chỉ khi có assignmentId)
  const assignmentId = String(formData.get('assignmentId') ?? '');
  if (assignmentId) {
    if (!uuid.safeParse(assignmentId).success) return { error: t.evaluate.invalid, step: 1 };

    const scores: Record<string, number> = {};
    for (const [key, value] of formData.entries()) {
      if (key.startsWith('score_')) scores[key.slice(6)] = Number(value);
    }

    const { error } = await supabase.rpc('submit_evaluation', {
      p_assignment_id: assignmentId,
      p_scores: scores,
      p_comment: '',
    });
    // "đã đánh giá" = đã nộp phiếu trước đó, bỏ qua để vẫn lưu được nhận xét
    if (error && !error.message.includes('đã đánh giá')) {
      if (error.code === '42501') return { error: t.evaluate.notStudent, step: 1 };
      if (error.message.includes('Học kỳ')) return { error: t.evaluate.closed, step: 1 };
      if (error.message.includes('không hợp lệ')) return { error: t.evaluate.invalid, step: 1 };
      console.error(error);
      return { error: t.evaluate.failed, step: 1 };
    }
  }

  // Bước 2: nhận xét
  const { data: reviewId, error } = await supabase.rpc('submit_review', {
    p_lecturer: v.lecturerId,
    p_rating: v.rating,
    p_difficulty: v.difficulty,
    p_would_take_again: v.wouldTakeAgain,
    p_subject: v.subjectId,
    p_comment: v.comment,
    p_tags: v.tags,
  });
  if (error) return { error: reviewError(t, error), step: 2 };

  if (typeof reviewId === 'string' && process.env.PHOBERT_API_URL) {
    after(() => analyzeReview(reviewId));
  }

  revalidatePath(`/lecturers/${v.lecturerId}`);
  revalidatePath('/me');
  redirect(`/lecturers/${v.lecturerId}?sent=1#reviews`);
}