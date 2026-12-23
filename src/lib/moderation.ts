// src/lib/moderation.ts
// Dữ liệu cho tab "Review moderation" của admin. RLS không cho ai (kể cả admin) đọc review của người khác,
// nên phần này dùng secret key → CHỈ gọi sau khi đã kiểm tra role = admin (xem app/admin).
// Không bao giờ lấy user_id / email người viết: admin kiểm duyệt nội dung, không cần biết ai viết.
import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

export type ModReview = {
  id: string;
  lecturer_id: string;
  lecturer: string;
  rating: number;
  comment: string | null;
  sentiment: 'positive' | 'neutral' | 'negative' | null;
  created_at: string;
  reports: number;
};

type Row = {
  id: string;
  lecturer_id: string;
  rating: number;
  comment: string | null;
  sentiment: ModReview['sentiment'];
  created_at: string;
  lecturers: { name: string } | null;
  review_reports: { count: number }[];
};

const COLS = 'id, lecturer_id, rating, comment, sentiment, created_at, lecturers(name), review_reports(count)';

const toMod = (r: Row): ModReview => ({
  id: r.id,
  lecturer_id: r.lecturer_id,
  lecturer: r.lecturers?.name ?? '?',
  rating: r.rating,
  comment: r.comment,
  sentiment: r.sentiment,
  created_at: r.created_at,
  reports: r.review_reports?.[0]?.count ?? 0,
});

// Bỏ dấu tiếng Việt + chữ thường để tìm "nguyen" vẫn ra "Nguyễn"
export function norm(s: string | null | undefined) {
  return (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase();
}
export const hit = (q: string, ...fields: (string | null | undefined)[]) =>
  !q || fields.some((f) => norm(f).includes(norm(q)));

// q: từ khoá tìm kiếm của admin (lọc theo bình luận hoặc tên giảng viên)
export async function getModerationData(q = '') {
  const db = createAdminClient();
  const [reports, latest] = await Promise.all([
    db.from('review_reports').select('review_id'),
    // Có từ khoá → lấy nhiều hơn rồi lọc (dữ liệu đồ án nhỏ, đủ dùng)
    db.from('reviews').select(COLS).order('created_at', { ascending: false }).limit(q ? 300 : 20),
  ]);
  if (reports.error) throw new Error(reports.error.message);
  if (latest.error) throw new Error(latest.error.message);

  // Các review có ít nhất 1 báo cáo, nhiều báo cáo nhất lên đầu
  const ids = [...new Set((reports.data ?? []).map((r) => r.review_id as string))].slice(0, 100);
  let reported: ModReview[] = [];
  if (ids.length > 0) {
    const { data, error } = await db.from('reviews').select(COLS).in('id', ids);
    if (error) throw new Error(error.message);
    reported = (data as unknown as Row[]).map(toMod).sort((a, b) => b.reports - a.reports);
  }
  const keep = (r: ModReview) => hit(q, r.comment, r.lecturer);
  return {
    reported: reported.filter(keep),
    latest: (latest.data as unknown as Row[]).map(toMod).filter(keep).slice(0, 50),
  };
}

// Cảm xúc bình luận theo giảng viên (view lecturer_sentiment) cho tab kết quả.
export async function getSentimentByLecturer() {
  const db = createAdminClient();
  const [{ data, error }, { data: names }] = await Promise.all([
    db.from('lecturer_sentiment').select('lecturer_id, positive, neutral, negative, labeled'),
    db.from('lecturers').select('id, name'),
  ]);
  if (error) throw new Error(error.message);
  const nameOf = new Map((names ?? []).map((l) => [l.id as string, l.name as string]));
  return (data ?? [])
    .map((r) => ({
      id: r.lecturer_id as string,
      name: nameOf.get(r.lecturer_id as string) ?? '?',
      positive: Number(r.positive),
      neutral: Number(r.neutral),
      negative: Number(r.negative),
      labeled: Number(r.labeled),
    }))
    .filter((r) => r.labeled > 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}
