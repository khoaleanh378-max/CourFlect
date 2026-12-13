import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import Header from '@/components/Header';
import { createClient, getCurrentProfile } from '@/lib/supabase/server';
import { fmt, plural } from '@/i18n/dictionaries';
import { getDict } from '@/i18n/server';
import {
  createAssignment,
  createLecturer,
  createSemester,
  createSubject,
  reanalyzeSentiment,
  toggleSemester,
  updateRole,
} from './actions';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.admin.title };
}

type Props = { searchParams: Promise<{ error?: string; ai?: string }> };

type ProfileRow = { id: string; email: string | null; role: string | null; lecturer_id: string | null };
type AssignmentRow = {
  id: string;
  lecturers: { name: string } | null;
  subjects: { code: string } | null;
  semesters: { name: string } | null;
};

// Trang quản trị tối giản: gán vai trò cho tài khoản được cấp, học kỳ, giảng viên, môn học, phân công.
export default async function AdminPage({ searchParams }: Props) {
  const [sp, { t }, profile] = await Promise.all([searchParams, getDict(), getCurrentProfile()]);
  if (!profile) redirect('/login?next=/admin');
  if (profile.role !== 'admin') redirect('/');

  const supabase = await createClient();
  const [profiles, lecturers, subjects, semesters, assignments, evaluations] = await Promise.all([
    supabase.from('profiles').select('id, email, role, lecturer_id').order('email'),
    supabase.from('lecturers').select('id, name').order('name'),
    supabase.from('subjects').select('id, code, name').order('code'),
    supabase.from('semesters').select('id, name, is_open').order('name'),
    supabase.from('teaching_assignments').select('id, lecturers(name), subjects(code), semesters(name)'),
    // Admin chỉ cần đếm số phiếu theo phân công, không xem ai viết (bảng phiếu không có user_id)
    supabase.from('evaluations').select('assignment_id, status'),
  ]);

  const counts = new Map<string, number>();
  const byStatus: Record<string, number> = { pending: 0, analyzed: 0, failed: 0 };
  (evaluations.data ?? []).forEach((e) => {
    counts.set(e.assignment_id, (counts.get(e.assignment_id) ?? 0) + 1);
    byStatus[e.status] = (byStatus[e.status] ?? 0) + 1;
  });
  const [aiOk, aiFailed] = (sp.ai ?? '').split('-');

  return (
    <div className="page">
      <Header />
      <main className="page-message page-wide">
        <h1>{t.admin.title}</h1>
        {sp.error && <p className="form-error" role="alert">{sp.error.slice(0, 300)}</p>}

        <section className="panel-box">
          <h2>{t.admin.ai}</h2>
          <p className="form-note">
            {fmt(t.admin.aiStatus, { analyzed: byStatus.analyzed, pending: byStatus.pending, failed: byStatus.failed })}
          </p>
          {sp.ai && <p className="form-note" role="status">{fmt(t.admin.aiDone, { ok: aiOk ?? 0, failed: aiFailed ?? 0 })}</p>}
          <form action={reanalyzeSentiment} className="admin-row">
            <button className="btn" type="submit">{t.admin.aiRetry}</button>
          </form>
        </section>

        <section className="panel-box">
          <h2>{t.admin.users}</h2>
          <p className="form-note">{t.admin.accountsHelp}</p>
          {((profiles.data ?? []) as ProfileRow[]).map((p) => (
            <form key={p.id} action={updateRole} className="admin-row">
              <input type="hidden" name="id" value={p.id} />
              <span className="admin-email">{p.email}</span>
              <select name="role" defaultValue={p.role ?? ''} aria-label={t.admin.users}>
                <option value="">{t.admin.noRole}</option>
                <option value="student">{t.admin.student}</option>
                <option value="lecturer">{t.admin.lecturer}</option>
                <option value="admin">{t.admin.admin}</option>
              </select>
              <select name="lecturer_id" defaultValue={p.lecturer_id ?? ''} aria-label={t.admin.linkLecturer}>
                <option value="">{t.admin.linkLecturer}</option>
                {lecturers.data?.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
              <button className="btn" type="submit">{t.admin.save}</button>
            </form>
          ))}
        </section>

        <section className="panel-box">
          <h2>{t.admin.semesters}</h2>
          {semesters.data?.map((s) => (
            <form key={s.id} action={toggleSemester} className="admin-row">
              <input type="hidden" name="id" value={s.id} />
              <input type="hidden" name="is_open" value={String(s.is_open)} />
              <span className="admin-email">{s.name}</span>
              <span>{s.is_open ? `● ${t.admin.open}` : `○ ${t.admin.closed}`}</span>
              <button className="link-btn" type="submit">{s.is_open ? t.admin.doClose : t.admin.doOpen}</button>
            </form>
          ))}
          <form action={createSemester} className="admin-row">
            <input name="name" required maxLength={60} placeholder={t.admin.semesterName} aria-label={t.admin.semesterName} />
            <button className="btn" type="submit">{t.admin.addSemester}</button>
          </form>
        </section>

        <section className="panel-box">
          <h2>{t.admin.lecturers}</h2>
          <form action={createLecturer} className="admin-row">
            <input name="name" required maxLength={100} placeholder={t.admin.lecturerName} aria-label={t.admin.lecturerName} />
            <select name="gender" defaultValue="other" aria-label="Gender">
              <option value="male">{t.admin.genderMale}</option>
              <option value="female">{t.admin.genderFemale}</option>
              <option value="other">{t.admin.genderOther}</option>
            </select>
            <input name="department" maxLength={100} placeholder={t.admin.department} aria-label={t.admin.department} />
            <button className="btn" type="submit">{t.admin.addLecturer}</button>
          </form>
        </section>

        <section className="panel-box">
          <h2>{t.admin.subjects}</h2>
          <p className="form-note">{subjects.data?.map((s) => `${s.code} ${s.name}`).join(' · ')}</p>
          <form action={createSubject} className="admin-row">
            <input name="code" required maxLength={20} placeholder={t.admin.subjectCode} aria-label={t.admin.subjectCode} />
            <input name="name" required maxLength={120} placeholder={t.admin.subjectName} aria-label={t.admin.subjectName} />
            <button className="btn" type="submit">{t.admin.addSubject}</button>
          </form>
        </section>

        <section className="panel-box">
          <h2>{t.admin.assignments}</h2>
          {(assignments.data ?? []).length === 0 ? (
            <p className="empty">{t.admin.noAssignments}</p>
          ) : (
            <ul className="admin-list">
              {((assignments.data ?? []) as unknown as AssignmentRow[]).map((a) => (
                <li key={a.id}>
                  {a.lecturers?.name} · {a.subjects?.code} · {a.semesters?.name} ·{' '}
                  <span className="muted">{plural(t.admin.evaluations, counts.get(a.id) ?? 0)}</span>
                </li>
              ))}
            </ul>
          )}
          <form action={createAssignment} className="admin-row">
            <select name="lecturer_id" required aria-label={t.admin.lecturers}>
              {lecturers.data?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
            <select name="subject_id" required aria-label={t.admin.subjects}>
              {subjects.data?.map((s) => <option key={s.id} value={s.id}>{s.code} {s.name}</option>)}
            </select>
            <select name="semester_id" required aria-label={t.admin.semesters}>
              {semesters.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <button className="btn" type="submit">{t.admin.addAssignment}</button>
          </form>
        </section>
      </main>
    </div>
  );
}
