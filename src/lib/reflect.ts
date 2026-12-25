// src/lib/reflect.ts
// Truy vấn cho luồng "Reflect" (phiếu 15+ tiêu chí → nhận xét) và trang cá nhân.
// Tất cả chạy bằng quyền của người đang đăng nhập (RLS), không dùng secret key.
import 'server-only';
import { createClient, getCurrentUser } from '@/lib/supabase/server';
import type { Subject } from '@/lib/types';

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

// 1 lớp = 1 phân công (giảng viên + môn + học kỳ) mà sinh viên có tên trong danh sách (bảng enrollments).
export type MyClass = {
  id: string; // mã phân công
  lecturerId: string;
  lecturer: string;
  subject: Subject;
  semester: string;
  when: 'now' | 'past' | 'next'; // học kỳ đang mở / đã qua / chưa tới
};

// "HK1 2026-2027" → "2026 HK1 2026-2027": so năm trước rồi mới tới học kỳ
export const semesterKey = (name: string) => `${name.match(/\d{4}/)?.[0] ?? ''} ${name}`;

type EnrollmentRow = {
  teaching_assignments: {
    id: string;
    lecturer_id: string;
    lecturers: { name: string };
    subjects: Subject;
    semesters: { name: string; is_open: boolean };
  };
};

// Các lớp của chính người đang đăng nhập, cũ trước mới sau. Có lecturerId thì chỉ lấy lớp học với giảng viên đó.
export async function getMyClasses(lecturerId?: string): Promise<MyClass[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const supabase = await createClient();
  let query = supabase
    .from('enrollments')
    .select('teaching_assignments!inner(id, lecturer_id, lecturers(name), subjects(id, code, name), semesters(name, is_open))')
    .eq('student_id', user.id); // RLS cho admin đọc lớp của mọi người, nên vẫn phải lọc rõ là của mình
  if (lecturerId) query = query.eq('teaching_assignments.lecturer_id', lecturerId);

  const [{ data, error }, { data: open }] = await Promise.all([
    query,
    supabase.from('semesters').select('name').eq('is_open', true),
  ]);
  if (error) console.error(error); // thường là chưa chạy db/005_enrollments.sql
  const current = (open ?? []).map((s) => semesterKey(s.name)).sort().at(-1);

  return ((data ?? []) as unknown as EnrollmentRow[])
    .map(({ teaching_assignments: a }): MyClass => ({
      id: a.id,
      lecturerId: a.lecturer_id,
      lecturer: a.lecturers.name,
      subject: { ...a.subjects, name: a.subjects.name.trim() },
      semester: a.semesters.name,
      // Học kỳ đóng mà đứng sau học kỳ đang mở là học kỳ admin chuẩn bị trước, chưa phải "đã học"
      when: a.semesters.is_open ? 'now' : current && semesterKey(a.semesters.name) > current ? 'next' : 'past',
    }))
    .sort((x, y) =>
      semesterKey(x.semester).localeCompare(semesterKey(y.semester)) ||
      x.subject.name.localeCompare(y.subject.name, 'vi') ||
      x.lecturer.localeCompare(y.lecturer, 'vi'),
    );
}

// Môn sinh viên đã học hoặc đang học với 1 giảng viên, mới nhất trước: chỉ các môn này mới đánh giá được
// (CSDL cũng chặn, xem has_studied trong db/005). `open` là lớp ở học kỳ đang mở, tức là có phiếu tiêu chí để điền.
export async function getReflectSubjects(lecturerId: string) {
  const classes = (await getMyClasses(lecturerId)).filter((c) => c.when !== 'next').reverse();
  const subjects = [...new Map(classes.map((c) => [c.subject.id, c.subject])).values()];
  return { subjects, open: classes.filter((c) => c.when === 'now') };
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

// Môn của 1 năm học kèm lớp mình đã học / đang học ở môn đó (rỗng = chưa học). year null = môn chưa xếp năm.
export type YearClass = MyClass & { sent: boolean; reviewed: boolean };
export type StudyYear = { year: number | null; subjects: { subject: Subject; classes: YearClass[] }[] };

// Năm học bắt đầu từ tháng 8: tháng 12/2026 thuộc năm học 2026-2027, nên khoá 2023 đang là năm 4.
export function studyYearOf(entryYear: number, now = new Date()) {
  const schoolYear = now.getFullYear() - (now.getMonth() < 7 ? 1 : 0);
  return schoolYear - entryYear + 1;
}

// Dữ liệu cho trang cá nhân: năm thứ mấy, môn từng năm, việc cần làm, review của mình và phiếu đã gửi.
export async function getConsoleData() {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const [reviews, done, classes, subjects, me] = await Promise.all([
    // RLS "own review: read": chỉ đọc được review của chính mình
    supabase
      .from('reviews')
      .select('id, lecturer_id, rating, created_at, lecturers(name)')
      .order('created_at', { ascending: false }),
    supabase.from('evaluation_participations').select('id, assignment_id'),
    getMyClasses(),
    supabase.from('subjects').select('id, code, name, study_year'),
    supabase.from('profiles').select('entry_year').eq('id', user?.id ?? '').maybeSingle(),
  ]);

  const myReviews = (reviews.data ?? []) as unknown as {
    id: string;
    lecturer_id: string;
    rating: number;
    created_at: string;
    lecturers: { name: string } | null;
  }[];
  const doneIds = new Set((done.data ?? []).map((d) => d.assignment_id as string));
  const reviewedIds = new Set(myReviews.map((r) => r.lecturer_id));
  const byId = new Map(classes.map((c) => [c.id, c]));

  const activity: Activity[] = [
    ...myReviews.slice(0, 20).map((r) => ({
      kind: 'review' as const,
      id: r.id,
      lecturerId: r.lecturer_id,
      name: r.lecturers?.name ?? '?',
      rating: r.rating,
      at: r.created_at,
    })),
    // Lượt tham gia KHÔNG có thời điểm (để không ghép được với phiếu) → hiện sau các review
    ...(done.data ?? []).flatMap((d) => {
      const c = byId.get(d.assignment_id as string);
      return c
        ? [{ kind: 'evaluation' as const, id: d.id as string, lecturerId: c.lecturerId, name: c.lecturer, subject: c.subject.name }]
        : [];
    }),
  ];

  const open = classes.filter((c) => c.when === 'now');

  // Gom môn theo năm. Trong 1 năm: môn đã học trước (theo học kỳ), môn chưa học xếp cuối
  const all = ((subjects.data ?? []) as (Subject & { study_year: number | null })[]).map((s) => ({
    year: s.study_year,
    subject: { id: s.id, code: s.code, name: s.name.trim() },
    classes: classes
      .filter((c) => c.subject.id === s.id)
      .map((c) => ({ ...c, sent: doneIds.has(c.id), reviewed: reviewedIds.has(c.lecturerId) })),
  }));
  const order = (x: (typeof all)[number]) => (x.classes[0] ? semesterKey(x.classes[0].semester) : '9999');
  const years: StudyYear[] = [1, 2, 3, 4, null]
    .map((year) => ({
      year,
      subjects: all
        .filter((x) => x.year === year && (year !== null || x.classes.length > 0))
        .sort((x, y) => order(x).localeCompare(order(y)) || x.subject.name.localeCompare(y.subject.name, 'vi')),
    }))
    .filter((y) => y.subjects.length > 0);

  const entryYear = (me.data?.entry_year as number | null | undefined) ?? null;
  const studyYear = entryYear === null ? 0 : studyYearOf(entryYear);

  return {
    activity,
    todo: open.filter((c) => !doneIds.has(c.id)),
    reviewCount: myReviews.length,
    hasOpen: open.length > 0,
    years,
    studyYear: studyYear > 0 ? studyYear : null, // null = không rõ khoá
  };
}
