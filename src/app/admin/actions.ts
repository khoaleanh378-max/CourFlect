'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient, getCurrentProfile } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { assignableRoles, isStaff } from '@/lib/roles';
import { fmt } from '@/i18n/dictionaries';
import { getDict } from '@/i18n/server';

// Thao tác quản trị. Quyền ghi thật sự do RLS (policy "admin write" dùng is_admin()) bảo vệ:
// kể cả gọi thẳng các action này bằng tài khoản khác thì DB vẫn từ chối.
// Kiểm tra role ở đây chỉ để báo lỗi sớm và rõ ràng.

const uuid = z.string().uuid();

async function adminClient() {
  const profile = await getCurrentProfile();
  if (!isStaff(profile?.role)) redirect('/');
  return createClient();
}

// Tab đang mở được gửi kèm form (input ẩn "tab") để quay lại đúng tab sau khi lưu.
const TABS = ['moderation', 'catalog', 'form', 'results', 'admins'] as const;
function tabOf(formData: FormData, fallback: string) {
  const v = String(formData.get('tab') ?? '');
  return (TABS as readonly string[]).includes(v) ? v : fallback;
}

// Lỗi đưa lên URL (?error=...) để trang admin hiện ra, không cần client component.
function done(tab: string, error?: { message: string } | null) {
  revalidatePath('/admin');
  const base = `/admin?tab=${tab}`;
  if (error) redirect(`${base}&error=${encodeURIComponent(error.message)}`);
  redirect(base);
}

export async function updateRole(formData: FormData) {
  const tab = tabOf(formData, 'catalog');
  const supabase = await adminClient();
  const id = String(formData.get('id') ?? '');
  const roleRaw = String(formData.get('role') ?? '');
  // Admin không cấp được quyền admin; không ai cấp được owner từ web
  const { t } = await getDict();
  const allowed = assignableRoles((await getCurrentProfile())?.role);
  if (roleRaw && !(allowed as string[]).includes(roleRaw)) return done(tab, { message: t.owner.notAllowed });
  const role = roleRaw || null;
  const lecturerRaw = String(formData.get('lecturer_id') ?? '');
  const lecturerId = role === 'lecturer' && uuid.safeParse(lecturerRaw).success ? lecturerRaw : null;
  if (!uuid.safeParse(id).success) return done(tab, { message: 'Invalid user' });

  // CHECK trong DB: role = lecturer thì bắt buộc có lecturer_id
  // RLS chặn dòng của admin/owner bằng cách cập nhật 0 dòng (không báo lỗi) → phải đếm dòng trả về
  const { data, error } = await supabase
    .from('profiles')
    .update({ role, lecturer_id: lecturerId })
    .eq('id', id)
    .select('id');
  done(tab, error ?? (data.length === 0 ? { message: t.owner.notAllowed } : null));
}

export async function createSemester(formData: FormData) {
  const tab = tabOf(formData, 'catalog');
  const supabase = await adminClient();
  const name = String(formData.get('name') ?? '').trim().slice(0, 60);
  if (!name) return done(tab, { message: 'Semester name is required' });
  const { error } = await supabase.from('semesters').insert({ name, is_open: false });
  done(tab, error);
}

export async function toggleSemester(formData: FormData) {
  const tab = tabOf(formData, 'catalog');
  const supabase = await adminClient();
  const id = String(formData.get('id') ?? '');
  if (!uuid.safeParse(id).success) return done(tab, { message: 'Invalid semester' });
  const { error } = await supabase
    .from('semesters')
    .update({ is_open: formData.get('is_open') !== 'true' })
    .eq('id', id);
  done(tab, error);
}

export async function createLecturer(formData: FormData) {
  const tab = tabOf(formData, 'catalog');
  const supabase = await adminClient();
  const name = String(formData.get('name') ?? '').trim().slice(0, 100);
  const genderRaw = String(formData.get('gender') ?? 'other');
  const gender = ['male', 'female', 'other'].includes(genderRaw) ? genderRaw : 'other';
  const department = String(formData.get('department') ?? '').trim().slice(0, 100) || null;
  if (!name) return done(tab, { message: 'Lecturer name is required' });
  const { error } = await supabase.from('lecturers').insert({ name, gender, department });
  done(tab, error);
}

export async function createSubject(formData: FormData) {
  const tab = tabOf(formData, 'catalog');
  const supabase = await adminClient();
  const code = String(formData.get('code') ?? '').trim().toUpperCase().slice(0, 20);
  const name = String(formData.get('name') ?? '').trim().slice(0, 120);
  const year = Number(formData.get('study_year')); // 1–4, để trống = chưa xếp năm
  if (!code || !name) return done(tab, { message: 'Subject code and name are required' });
  const { error } = await supabase
    .from('subjects')
    .insert({ code, name, study_year: [1, 2, 3, 4].includes(year) ? year : null });
  done(tab, error);
}

export async function createAssignment(formData: FormData) {
  const tab = tabOf(formData, 'catalog');
  const supabase = await adminClient();
  const ids = ['lecturer_id', 'subject_id', 'semester_id'].map((k) => String(formData.get(k) ?? ''));
  if (!ids.every((v) => uuid.safeParse(v).success)) return done(tab, { message: 'Choose lecturer, subject and semester' });
  const [lecturer_id, subject_id, semester_id] = ids;
  const { error } = await supabase.from('teaching_assignments').insert({ lecturer_id, subject_id, semester_id });
  if (!error) {
    // Môn phải nằm trong lecturer_subjects thì mới hiện ở trang giảng viên và submit_review mới nhận.
    // Bảng này không có policy ghi cho admin → dùng secret key (đã kiểm tra role ở adminClient). Lỗi thì bỏ qua.
    try {
      await createAdminClient()
        .from('lecturer_subjects')
        .upsert({ lecturer_id, subject_id }, { onConflict: 'lecturer_id,subject_id', ignoreDuplicates: true });
    } catch {
      // thiếu SUPABASE_SECRET_KEY: phân công vẫn được tạo
    }
  }
  done(tab, error);
}

// Thêm sinh viên vào lớp (bảng enrollments, RLS "admin write"). Chỉ người có tên trong lớp mới gửi phiếu và nhận xét được.
// Mỗi mục cách nhau bằng khoảng trắng hoặc dấu phẩy: MSSV, email, hoặc năm nhập học (2023 = cả khoá 2023).
export async function enrollStudents(formData: FormData) {
  const tab = tabOf(formData, 'catalog');
  const supabase = await adminClient();
  const { t } = await getDict();
  const assignmentId = String(formData.get('assignment_id') ?? '');
  const items = new Set(String(formData.get('students') ?? '').toLowerCase().split(/[\s,;]+/).filter(Boolean));
  if (!uuid.safeParse(assignmentId).success || items.size === 0) return done(tab, { message: t.admin.enrollEmpty });

  const { data: students, error } = await supabase.from('profiles').select('id, email, entry_year').eq('role', 'student');
  if (error) return done(tab, error);

  const ids = new Set<string>();
  const missing: string[] = [];
  for (const item of items) {
    const found = students.filter((p) => {
      const email = String(p.email).toLowerCase();
      return item === email || item === email.split('@')[0] || item === String(p.entry_year);
    });
    if (found.length === 0) missing.push(item);
    found.forEach((p) => ids.add(p.id));
  }
  if (ids.size > 0) {
    const { error: failed } = await supabase.from('enrollments').upsert(
      [...ids].map((student_id) => ({ student_id, assignment_id: assignmentId })),
      { onConflict: 'student_id,assignment_id', ignoreDuplicates: true }, // đã có tên thì bỏ qua
    );
    if (failed) return done(tab, failed);
  }
  done(tab, missing.length > 0 ? { message: fmt(t.admin.enrollMissing, { list: missing.slice(0, 20).join(', ') }) } : null);
}

// Chạy PhoBERT cho các review có bình luận nhưng chưa có nhãn (server free hay ngủ nên có thể lỗi lần đầu).
export async function reanalyzeSentiment() {
  const tab = 'moderation';
  await adminClient(); // chỉ admin được bấm
  const { analyzePending } = await import('@/lib/sentiment');
  let result: { ok: number; code: string | null };
  try {
    result = await analyzePending();
  } catch (e) {
    // Thường là thiếu PHOBERT_API_URL / SUPABASE_SECRET_KEY trong .env.local
    return done(tab, { message: e instanceof Error ? e.message : 'PhoBERT error' });
  }
  revalidatePath('/admin');
  redirect(`/admin?tab=moderation&ai=${result.ok}${result.code ? `-${result.code}` : ''}`);
}

// ---------- Tab "Review moderation" ----------
// Xoá review (kèm tag, vote, báo cáo nhờ ON DELETE CASCADE). RLS không cho admin xoá review người khác
// nên dùng secret key; quyền admin đã kiểm tra ở adminClient().
export async function deleteReview(formData: FormData) {
  const tab = tabOf(formData, 'moderation');
  await adminClient();
  const id = String(formData.get('id') ?? '');
  if (!uuid.safeParse(id).success) return done(tab, { message: 'Invalid review' });
  const { error } = await createAdminClient().from('reviews').delete().eq('id', id);
  revalidatePath('/lecturers/[id]', 'page');
  done(tab, error);
}

// "Giữ lại": bỏ các báo cáo của review này
export async function keepReview(formData: FormData) {
  const tab = tabOf(formData, 'moderation');
  await adminClient();
  const id = String(formData.get('id') ?? '');
  if (!uuid.safeParse(id).success) return done(tab, { message: 'Invalid review' });
  const { error } = await createAdminClient().from('review_reports').delete().eq('review_id', id);
  done(tab, error);
}

// ---------- Tab "Evaluation form" (RLS: policy admin write trên criteria, app_settings) ----------
export async function toggleCriterion(formData: FormData) {
  const tab = tabOf(formData, 'form');
  const supabase = await adminClient();
  const id = String(formData.get('id') ?? '');
  if (!uuid.safeParse(id).success) return done(tab, { message: 'Invalid criterion' });
  const { error } = await supabase
    .from('criteria')
    .update({ is_active: formData.get('is_active') !== 'true' })
    .eq('id', id);
  done(tab, error);
}

export async function addCriterion(formData: FormData) {
  const tab = tabOf(formData, 'form');
  const supabase = await adminClient();
  const groupId = String(formData.get('group_id') ?? '');
  const content = String(formData.get('content') ?? '').trim().slice(0, 300);
  if (!uuid.safeParse(groupId).success || !content) return done(tab, { message: 'Choose a group and type the criterion' });
  // Đặt cuối cùng: sort_order lớn nhất hiện có + 1
  const { data: last } = await supabase
    .from('criteria')
    .select('sort_order')
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase
    .from('criteria')
    .insert({ group_id: groupId, content, sort_order: (last?.sort_order ?? 0) + 1, is_active: true });
  done(tab, error);
}

export async function setMinEvaluations(formData: FormData) {
  const tab = tabOf(formData, 'form');
  const supabase = await adminClient();
  const n = Number(formData.get('value'));
  if (!Number.isInteger(n) || n < 1 || n > 100) return done(tab, { message: 'Enter a number from 1 to 100' });
  const { error } = await supabase
    .from('app_settings')
    .upsert({ key: 'min_evaluations_to_show', value: String(n) });
  done(tab, error);
}
