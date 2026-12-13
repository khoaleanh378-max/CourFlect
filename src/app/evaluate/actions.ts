'use server';

import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { analyzeEvaluation } from '@/lib/sentiment';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getDict } from '@/i18n/server';

export type EvalState = { error?: string };

// Gửi phiếu qua hàm SQL submit_evaluation (SECURITY DEFINER). Mọi kiểm tra quan trọng nằm trong DB:
// đúng vai trò sinh viên, học kỳ đang mở, chấm đủ tiêu chí 1–5, không chấm trùng.
// Hàm ghi "ai đã chấm" vào evaluation_participations và nội dung vào evaluations (không có user_id) → ẩn danh.
export async function submitEvaluation(
  assignmentId: string,
  _prev: EvalState,
  formData: FormData,
): Promise<EvalState> {
  const { t } = await getDict();
  if (!z.string().uuid().safeParse(assignmentId).success) return { error: t.evaluate.invalid };

  // Gom các ô "score_<criterion_id>" thành object { criterion_id: điểm }
  const scores: Record<string, number> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith('score_')) scores[key.slice(6)] = Number(value);
  }
  const comment = String(formData.get('comment') ?? '').trim().slice(0, 2000);

  const supabase = await createClient();
  // Hàm trả về id phiếu vừa lưu (status = 'pending') để gửi cho PhoBERT
  const { data: evaluationId, error } = await supabase.rpc('submit_evaluation', {
    p_assignment_id: assignmentId,
    p_scores: scores,
    p_comment: comment,
  });

  if (error) {
    // Hàm SQL báo lỗi bằng tiếng Việt; đổi sang thông điệp theo ngôn ngữ người dùng
    if (error.code === '42501') return { error: t.evaluate.notStudent };
    if (error.message.includes('đã đánh giá')) return { error: t.evaluate.already };
    if (error.message.includes('Học kỳ')) return { error: t.evaluate.closed };
    if (error.message.includes('không hợp lệ')) return { error: t.evaluate.invalid };
    console.error(error);
    return { error: t.evaluate.failed };
  }

  // PhoBERT chạy SAU khi đã trả trang cho sinh viên: AI chậm/lỗi không làm hỏng việc gửi phiếu.
  // Lỗi thì phiếu thành 'failed', admin bấm "Phân tích lại" ở /admin.
  if (typeof evaluationId === 'string' && process.env.PHOBERT_API_URL && process.env.SUPABASE_SECRET_KEY) {
    after(() => analyzeEvaluation(evaluationId));
  }
  redirect('/evaluate?sent=1');
}
