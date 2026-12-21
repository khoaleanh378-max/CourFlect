// src/lib/reflect.ts
// Truy vấn cho luồng "Reflect" (phiếu 15+ tiêu chí → nhận xét) và trang cá nhân.
// Tất cả chạy bằng quyền của người đang đăng nhập (RLS), không dùng secret key.
import 'server-only';
import { createClient } from '@/lib/supabase/server';
import type { Lecturer, Subject } from '@/lib/types';

export type CriteriaGroup = { id: string; name: string; criteria: { id: string; content: string }[] };

type GroupRow = {
  id: string;
  name: string;
  sort_order: number;
  criteria: { id: string; content: string; sort_order: number; is_active: boolean }[];
};

// Các nhóm tiêu chí đang dùng, sắp theo thứ tự. Đánh số STT liên tục 01, 02... ở giao diện.
export async function getCriteriaGroups(): Promise<CriteriaGroup[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('criteria_groups')
    .select('id, name, sort_order, criteria(id, content, sort_order, is_active)')
    .order('sort_order');
  if (error) throw new Error(error.message);
  return ((data ?? []) as GroupRow[])
    .map((g) => ({
      id: g.id,
      name: g.name,
      criteria: g.criteria
        .filter((c) => c.is_active)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((c) => ({ id: c.id, content: c.content })),
    }))
    .filter((g) => g.criteria.length > 0);
}

// Các phân công của giảng viên ở học kỳ ĐANG MỞ, kèm môn. Môn không có phân công → luồng chỉ còn bước nhận xét.
export async function getOpenAssignments(lecturerId: string): Promise<{ id: string; subject: Subject }[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('teaching_assignments')
    .select('id, subjects(id, code, name), semesters!inner(is_open)')
    .eq('lecturer_id', lecturerId)
    .eq('semesters.is_open', true);
  return ((data ?? []) as unknown as { id: string; subjects: Subject | null }[])
    .filter((a) => a.subjects)
    .map((a) => ({ id: a.id, subject: a.subjects! }));
}

// Môn để chọn khi đánh giá = môn trong lecturer_subjects ∪ môn có phân công ở học kỳ đang mở.
// (Dữ liệu hiện tại: phân công có, nhưng lecturer_subjects có thể còn trống.)
export async function getReflectSubjects(lecturer: Lecturer) {
  const open = await getOpenAssignments(lecturer.id);
  const subjects = [...lecturer.subjects];
  for (const a of open) if (!subjects.some((s) => s.id === a.subject.id)) subjects.push(a.subject);
  return { subjects, open };
}

// Sinh viên đã gửi phiếu cho phân công này chưa? RLS chỉ trả về lượt của chính họ.
export async function hasEvaluated(assignmentId: string): Promise<boolean> {
  const supabase = await createClient();
  const { count } = await supabase
    .from('evaluation_participations')
    .select('id', { count: 'exact', head: true })
    .eq('assignment_id', assignmentId);
  return (count ?? 0) > 0;
}

export type Activity =
  | { kind: 'review'; id: string; lecturerId: string; name: string; rating: number; at: string }
  | { kind: 'evaluation'; id: string; lecturerId: string; name: string; subject: string };

type OpenRow = {
  id: string;
  lecturer_id: string;
  lecturers: { name: string } | null;
  subjects: { id: string; code: string; name: string } | null;
  semesters: { name: string; is_open: boolean } | null;
};

// Dữ liệu cho trang cá nhân: review của chính mình, phiếu đã gửi, và các phân công còn chờ đánh giá.
export async function getConsoleData() {
  const supabase = await createClient();
  const [reviews, done, open] = await Promise.all([
    // RLS "own review: read": chỉ đọc được review của chính mình
    supabase
      .from('reviews')
      .select('id, lecturer_id, rating, created_at, lecturers(name)')
      .order('created_at', { ascending: false })
      .limit(20),
    supabase.from('evaluation_participations').select('id, assignment_id'),
    supabase
      .from('teaching_assignments')
      .select('id, lecturer_id, lecturers(name), subjects(id, code, name), semesters!inner(name, is_open)')
      .eq('semesters.is_open', true),
  ]);

  const doneIds = new Set((done.data ?? []).map((d) => d.assignment_id as string));
  const openRows = (open.data ?? []) as unknown as OpenRow[];
  const byId = new Map(openRows.map((a) => [a.id, a]));

  const activity: Activity[] = [
    ...((reviews.data ?? []) as unknown as {
      id: string;
      lecturer_id: string;
      rating: number;
      created_at: string;
      lecturers: { name: string } | null;
    }[]).map((r) => ({
      kind: 'review' as const,
      id: r.id,
      lecturerId: r.lecturer_id,
      name: r.lecturers?.name ?? '?',
      rating: r.rating,
      at: r.created_at,
    })),
    // Lượt tham gia KHÔNG có thời điểm (để không ghép được với phiếu) → hiện sau các review
    ...(done.data ?? []).flatMap((d) => {
      const a = byId.get(d.assignment_id as string);
      return a
        ? [{
            kind: 'evaluation' as const,
            id: d.id as string,
            lecturerId: a.lecturer_id,
            name: a.lecturers?.name ?? '?',
            subject: a.subjects?.name ?? '',
          }]
        : [];
    }),
  ];

  const todo = openRows
    .filter((a) => !doneIds.has(a.id))
    .sort((x, y) => (x.lecturers?.name ?? '').localeCompare(y.lecturers?.name ?? '', 'vi'));

  return { activity, todo, reviewCount: (reviews.data ?? []).length, hasOpen: openRows.length > 0 };
}
