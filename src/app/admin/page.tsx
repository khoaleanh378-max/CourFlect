// src/app/admin/page.tsx
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Header from '@/components/Header';
import ConsoleTop from '@/components/ConsoleTop';
import ConfirmButton from '@/components/ConfirmButton';
import SentimentCharts from '@/components/SentimentCharts';
import NewAdminForm from '@/components/NewAdminForm';
import PendingButton from '@/components/PendingButton';
import { createClient, getCurrentProfile, getCurrentUser } from '@/lib/supabase/server';
import { getModerationData, getSentimentByLecturer, hit, type ModReview } from '@/lib/moderation';
import { countReviewSentiment } from '@/lib/sentiment';
import { semesterKey } from '@/lib/reflect';
import { accountName } from '@/lib/format';
import { assignableRoles, canEditUser, isStaff, type Role } from '@/lib/roles';
import { timeAgo } from '@/lib/time';
import { fmt, plural, type Dict, type Locale } from '@/i18n/dictionaries';
import { getDict } from '@/i18n/server';
import {
  addCriterion,
  createAssignment,
  createLecturer,
  createSemester,
  createSubject,
  deleteReview,
  enrollStudents,
  keepReview,
  reanalyzeSentiment,
  setMinEvaluations,
  toggleCriterion,
  toggleSemester,
  updateRole,
} from './actions';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.console.admin };
}

const TABS = ['dashboard', 'moderation', 'catalog', 'form', 'results', 'admins'] as const;
type Tab = (typeof TABS)[number];

type Props = { searchParams: Promise<{ tab?: string; error?: string; ai?: string; q?: string }> };

// Figma trang 8 "Admin’s Console": ảnh + nhãn Administrator + tên + email, "Workspace" gồm
// menu trái 5 mục và khung nội dung bên phải. Mặc định mở Dashboard (cả khi admin vừa đăng nhập).
export default async function AdminPage({ searchParams }: Props) {
  const [sp, { t, locale }, profile, user] = await Promise.all([
    searchParams,
    getDict(),
    getCurrentProfile(),
    getCurrentUser(),
  ]);
  if (!user || !profile) redirect('/login?next=/admin');
  if (!isStaff(profile.role)) redirect('/');
  const isOwner = profile.role === 'owner';
  // Tab "Tài khoản quản trị" chỉ dành cho owner
  const tabs = TABS.filter((x) => x !== 'admins' || isOwner);

  const tab: Tab = (tabs as readonly string[]).includes(sp.tab ?? '') ? (sp.tab as Tab) : 'dashboard';
  // Từ khoá tìm kiếm: lọc phía server trong từng tab (giới hạn độ dài cho an toàn)
  const q = (sp.q ?? '').trim().slice(0, 80);

  return (
    <div className="page">
      <Header variant="console" subtitle={t.console.admin} />
      <main className="console">
        <ConsoleTop
          name={profile.full_name || accountName(user)}
          email={user.email ?? ''}
          badge={isOwner ? t.console.roles.owner : t.console.administrator}
          t={t}
        />

        <h2 className="console-h">{t.console.workspace}</h2>
        <div className="workspace">
          <nav className="ws-tabs" aria-label={t.console.workspace}>
            {tabs.map((x) => (
              <Link key={x} href={`/admin?tab=${x}`} aria-current={tab === x ? 'page' : undefined}>
                {t.console.tabs[x]}
              </Link>
            ))}
          </nav>
          <section className="ws-panel">
            {/* Thanh tìm kiếm: form GET bình thường → /admin?tab=…&q=… (không cần JavaScript) */}
            {tab !== 'dashboard' && <form className="ws-search" role="search" action="/admin">
              <input type="hidden" name="tab" value={tab} />
              <input type="search" name="q" defaultValue={q} placeholder={t.console.search} aria-label={t.console.search} maxLength={80} />
              <button className="pill-btn small" type="submit">{t.console.searchBtn}</button>
              {q && <Link href={`/admin?tab=${tab}`} className="link-btn">{t.console.clear}</Link>}
            </form>}
            {q && tab !== 'dashboard' && <p className="form-note" role="status">{fmt(t.console.found, { q })}</p>}
            {sp.error && <p className="form-error" role="alert">{sp.error.slice(0, 300)}</p>}
            {tab === 'moderation' && <Moderation t={t} locale={locale} ai={sp.ai} q={q} />}
            {tab === 'catalog' && <Catalog t={t} q={q} actor={profile.role} />}
            {tab === 'form' && <FormTab t={t} q={q} />}
            {tab === 'results' && <Results t={t} q={q} />}
            {tab === 'admins' && <Admins t={t} q={q} actor={profile.role} />}
            {tab === 'dashboard' && <Dashboard t={t} />}
          </section>
        </div>
      </main>
    </div>
  );
}

const TabInput = ({ tab }: { tab: Tab }) => <input type="hidden" name="tab" value={tab} />;

// ---------------- Review moderation ----------------
// Mã lỗi từ analyzePending (lib/sentiment.ts) → câu giải thích cho admin
function aiReason(t: Dict, code: string) {
  const e = t.admin.aiError;
  if (/^5\d\d$/.test(code)) return fmt(e.down, { code });
  if (/^4\d\d$/.test(code)) return fmt(e.address, { code });
  return code === 'timeout' ? e.timeout : code === 'network' ? e.network : e.other;
}

async function Moderation({ t, locale, ai, q }: { t: Dict; locale: Locale; ai?: string; q: string }) {
  // Cần SUPABASE_SECRET_KEY (server-only). Thiếu thì báo rõ, các tab khác vẫn chạy.
  const [data, counts] = await Promise.all([
    getModerationData(q).catch(() => null),
    countReviewSentiment().catch(() => null),
  ]);
  // Kết quả lần bấm vừa rồi: "3" = xong 3 review, "0-503" = dừng vì PhoBERT trả lỗi HTTP 503
  const [aiOk = '', aiCode] = (ai ?? '').split('-');

  return (
    <>
      <div className="ws-block">
        <h3>{t.admin.ai}</h3>
        {counts && <p className="form-note">{fmt(t.admin.aiStatus, counts)}</p>}
        {/^\d+$/.test(aiOk) && (!aiCode || aiOk !== '0') && (
          <p className="form-note" role="status">{plural(t.admin.aiDone, Number(aiOk))}</p>
        )}
        {aiCode && <p className="form-error" role="alert">{aiReason(t, aiCode)}</p>}
        <form action={reanalyzeSentiment}>
          <PendingButton label={t.admin.aiRetry} pendingLabel={t.admin.aiRunning} />
        </form>
      </div>

      {!data ? (
        <p className="form-error">{t.mod.needsKey}</p>
      ) : (
        <>
          <div className="ws-block">
            <h3>{t.mod.reported}</h3>
            {data.reported.length === 0 ? (
              <p className="empty">{q ? fmt(t.console.noMatch, { q }) : t.mod.noReports}</p>
            ) : (
              <ul className="mod-list">
                {data.reported.map((r) => <ModItem key={r.id} r={r} t={t} locale={locale} reported />)}
              </ul>
            )}
          </div>
          <div className="ws-block">
            <h3>{t.mod.latest}</h3>
            {data.latest.length === 0 ? (
              <p className="empty">{q ? fmt(t.console.noMatch, { q }) : t.mod.noReviews}</p>
            ) : (
              <ul className="mod-list">
                {data.latest.map((r) => <ModItem key={r.id} r={r} t={t} locale={locale} />)}
              </ul>
            )}
          </div>
        </>
      )}
    </>
  );
}

function ModItem({ r, t, locale, reported = false }: { r: ModReview; t: Dict; locale: Locale; reported?: boolean }) {
  const mood = !r.comment ? 'none' : r.sentiment ?? 'pending';
  return (
    <li className="mod-item">
      <div className="mod-head">
        <span className="mod-rate">{Number(r.rating).toFixed(1)} ★</span>
        <Link href={`/lecturers/${r.lecturer_id}#review-${r.id}`}>{fmt(t.mod.on, { name: r.lecturer })}</Link>
        <span className={`mood mood-${mood}`}>{t.mod.sentiment[mood]}</span>
        {r.reports > 0 && <span className="mod-reports">⚑ {plural(t.mod.reports, r.reports)}</span>}
        <time dateTime={r.created_at}>{timeAgo(r.created_at, locale)}</time>
      </div>
      {/* Bình luận là DỮ LIỆU người dùng: React tự escape, không render HTML */}
      <p className={r.comment ? '' : 'muted'}>{r.comment ?? t.card.noComment}</p>
      <div className="mod-actions">
        {reported && (
          <form action={keepReview}>
            <TabInput tab="moderation" />
            <input type="hidden" name="id" value={r.id} />
            <button className="link-btn" type="submit">{t.mod.keep}</button>
          </form>
        )}
        <form action={deleteReview}>
          <TabInput tab="moderation" />
          <input type="hidden" name="id" value={r.id} />
          <ConfirmButton className="link-btn danger" message={t.mod.removeConfirm}>{t.mod.remove}</ConfirmButton>
        </form>
      </div>
    </li>
  );
}

// ---------------- Lecturers & courses ----------------
type ProfileRow = { id: string; email: string | null; role: string | null; lecturer_id: string | null };
type AssignmentRow = {
  id: string;
  lecturers: { name: string } | null;
  subjects: { code: string } | null;
  semesters: { name: string; is_open: boolean } | null;
  enrollments?: { count: number }[];
};

// Học kỳ mới nhất lên đầu, trong 1 học kỳ thì theo tên giảng viên
const byNewest = (a: AssignmentRow, b: AssignmentRow) =>
  semesterKey(b.semesters?.name ?? '').localeCompare(semesterKey(a.semesters?.name ?? '')) ||
  (a.lecturers?.name ?? '').localeCompare(b.lecturers?.name ?? '', 'vi');

type LecturerOpt = { id: string; name: string };

// 1 dòng "email + vai trò". Dòng mà người xem không được sửa (admin nhìn admin khác, dòng owner) chỉ hiện chữ.
function UserRow({ p, tab, actor, lecturers, t }: { p: ProfileRow; tab: Tab; actor: Role | null; lecturers: LecturerOpt[]; t: Dict }) {
  if (!canEditUser(actor, p.role)) {
    return (
      <div className="admin-row">
        <span className="admin-email">{p.email}</span>
        <span className="muted">🔒 {t.console.roles[(p.role as Role | null) ?? 'none']}</span>
      </div>
    );
  }
  return (
    <form action={updateRole} className="admin-row">
      <TabInput tab={tab} />
      <input type="hidden" name="id" value={p.id} />
      <span className="admin-email">{p.email}</span>
      <select name="role" defaultValue={p.role ?? ''} aria-label={t.admin.users}>
        <option value="">{t.admin.noRole}</option>
        {assignableRoles(actor).map((r) => <option key={r} value={r}>{t.console.roles[r]}</option>)}
      </select>
      <select name="lecturer_id" defaultValue={p.lecturer_id ?? ''} aria-label={t.admin.linkLecturer}>
        <option value="">{t.admin.linkLecturer}</option>
        {lecturers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
      </select>
      <button className="pill-btn small" type="submit">{t.admin.save}</button>
    </form>
  );
}

// ---------------- Tài khoản quản trị (chỉ owner) ----------------
async function Admins({ t, q, actor }: { t: Dict; q: string; actor: Role | null }) {
  const supabase = await createClient();
  const [{ data: staff }, { data: lecturers }] = await Promise.all([
    supabase.from('profiles').select('id, email, role, lecturer_id').in('role', ['owner', 'admin']).order('role', { ascending: false }).order('email'),
    supabase.from('lecturers').select('id, name').order('name'),
  ]);
  const shown = ((staff ?? []) as ProfileRow[]).filter((p) => hit(q, p.email, p.role));
  return (
    <>
      <div className="ws-block">
        <h3>{t.owner.createTitle}</h3>
        <p className="form-note">{t.owner.createHelp}</p>
        <NewAdminForm />
      </div>
      <div className="ws-block">
        <h3>{t.owner.listTitle}</h3>
        <p className="form-note">{t.owner.listHelp}</p>
        {shown.length === 0 && <p className="empty">{fmt(t.console.noMatch, { q })}</p>}
        {shown.map((p) => <UserRow key={`${p.id}-${p.role}`} p={p} tab="admins" actor={actor} lecturers={lecturers ?? []} t={t} />)}
      </div>
    </>
  );
}

async function Catalog({ t, q, actor }: { t: Dict; q: string; actor: Role | null }) {
  const supabase = await createClient();
  const [profiles, lecturers, subjects, semesters, assignments, evaluations] = await Promise.all([
    supabase.from('profiles').select('id, email, role, lecturer_id').order('email'),
    supabase.from('lecturers').select('id, name').order('name'),
    supabase.from('subjects').select('id, code, name, study_year').order('code'),
    supabase.from('semesters').select('id, name, is_open').order('name'),
    supabase.from('teaching_assignments').select('id, lecturers(name), subjects(code), semesters(name, is_open), enrollments(count)'),
    // Chỉ đếm số phiếu theo phân công; bảng phiếu không có user_id
    supabase.from('evaluations').select('assignment_id'),
  ]);
  const counts = new Map<string, number>();
  (evaluations.data ?? []).forEach((e) => counts.set(e.assignment_id, (counts.get(e.assignment_id) ?? 0) + 1));
  // Lọc theo từ khoá (danh sách để chọn trong <select> vẫn đầy đủ)
  const lecName = new Map((lecturers.data ?? []).map((l) => [l.id as string, l.name as string]));
  const shownProfiles = ((profiles.data ?? []) as ProfileRow[]).filter((p) =>
    hit(q, p.email, p.role, p.lecturer_id ? lecName.get(p.lecturer_id) : null),
  );
  const allSemesters = (semesters.data ?? []).sort((a, b) => semesterKey(b.name).localeCompare(semesterKey(a.name))); // mới nhất trước
  const shownSemesters = allSemesters.filter((s) => hit(q, s.name));
  const shownLecturers = (lecturers.data ?? []).filter((l) => hit(q, l.name));
  const shownSubjects = (subjects.data ?? []).filter((s) => hit(q, s.code, s.name));
  const allAssignments = ((assignments.data ?? []) as unknown as AssignmentRow[]).sort(byNewest);
  const shownAssignments = allAssignments.filter((a) =>
    hit(q, a.lecturers?.name, a.subjects?.code, a.semesters?.name),
  );

  return (
    <>
      <div className="ws-block">
        <h3>{t.admin.users}</h3>
        <p className="form-note">{t.admin.accountsHelp}</p>
        {shownProfiles.map((p) => (
          <UserRow key={`${p.id}-${p.role}`} p={p} tab="catalog" actor={actor} lecturers={lecturers.data ?? []} t={t} />
        ))}
      </div>

      <div className="ws-block">
        <h3>{t.admin.semesters}</h3>
        {shownSemesters.map((s) => (
          <form key={s.id} action={toggleSemester} className="admin-row">
            <TabInput tab="catalog" />
            <input type="hidden" name="id" value={s.id} />
            <input type="hidden" name="is_open" value={String(s.is_open)} />
            <span className="admin-email">{s.name}</span>
            <span>{s.is_open ? `● ${t.admin.open}` : `○ ${t.admin.closed}`}</span>
            <button className="link-btn" type="submit">{s.is_open ? t.admin.doClose : t.admin.doOpen}</button>
          </form>
        ))}
        <form action={createSemester} className="admin-row">
          <TabInput tab="catalog" />
          <input name="name" required maxLength={60} placeholder={t.admin.semesterName} aria-label={t.admin.semesterName} />
          <button className="pill-btn small" type="submit">{t.admin.addSemester}</button>
        </form>
      </div>

      <div className="ws-block">
        <h3>{t.admin.lecturers}</h3>
        <p className="form-note">{shownLecturers.map((l) => l.name).join(' · ')}</p>
        <form action={createLecturer} className="admin-row">
          <TabInput tab="catalog" />
          <input name="name" required maxLength={100} placeholder={t.admin.lecturerName} aria-label={t.admin.lecturerName} />
          <select name="gender" defaultValue="other" aria-label="Gender">
            <option value="male">{t.admin.genderMale}</option>
            <option value="female">{t.admin.genderFemale}</option>
            <option value="other">{t.admin.genderOther}</option>
          </select>
          <input name="department" maxLength={100} placeholder={t.admin.department} aria-label={t.admin.department} />
          <button className="pill-btn small" type="submit">{t.admin.addLecturer}</button>
        </form>
      </div>

      <div className="ws-block">
        <h3>{t.admin.subjects}</h3>
        {[1, 2, 3, 4, null].map((year) => {
          const list = shownSubjects.filter((s) => s.study_year === year);
          return list.length > 0 && (
            <p key={year ?? 'none'} className="form-note">
              <strong>{year ? fmt(t.console.year, { n: year }) : t.admin.noYear}:</strong>{' '}
              {list.map((s) => `${s.code} ${s.name.trim()}`).join(' · ')}
            </p>
          );
        })}
        <form action={createSubject} className="admin-row">
          <TabInput tab="catalog" />
          <input name="code" required maxLength={20} placeholder={t.admin.subjectCode} aria-label={t.admin.subjectCode} />
          <input name="name" required maxLength={120} placeholder={t.admin.subjectName} aria-label={t.admin.subjectName} />
          <select name="study_year" defaultValue="" aria-label={t.console.years}>
            <option value="">{t.admin.noYear}</option>
            {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{fmt(t.console.year, { n })}</option>)}
          </select>
          <button className="pill-btn small" type="submit">{t.admin.addSubject}</button>
        </form>
      </div>

      <div className="ws-block">
        <h3>{t.admin.assignments}</h3>
        {shownAssignments.length === 0 ? (
          <p className="empty">{q ? fmt(t.console.noMatch, { q }) : t.admin.noAssignments}</p>
        ) : (
          <ul className="admin-list">
            {shownAssignments.map((a) => (
              <li key={a.id}>
                {a.lecturers?.name} · {a.subjects?.code} · {a.semesters?.name} ·{' '}
                <span className="muted">
                  {plural(t.admin.students, a.enrollments?.[0]?.count ?? 0)} · {plural(t.admin.evaluations, counts.get(a.id) ?? 0)}
                </span>
              </li>
            ))}
          </ul>
        )}
        <form action={createAssignment} className="admin-row">
          <TabInput tab="catalog" />
          <select name="lecturer_id" required aria-label={t.admin.lecturers}>
            {lecturers.data?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
          <select name="subject_id" required aria-label={t.admin.subjects}>
            {subjects.data?.map((s) => <option key={s.id} value={s.id}>{s.code} {s.name}</option>)}
          </select>
          <select name="semester_id" required aria-label={t.admin.semesters} defaultValue={allSemesters.find((s) => s.is_open)?.id}>
            {allSemesters.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button className="pill-btn small" type="submit">{t.admin.addAssignment}</button>
        </form>
        <form action={enrollStudents} className="admin-row">
          <TabInput tab="catalog" />
          <select name="assignment_id" required aria-label={t.admin.assignments}>
            {allAssignments.map((a) => (
              <option key={a.id} value={a.id}>{a.lecturers?.name} · {a.subjects?.code} · {a.semesters?.name}</option>
            ))}
          </select>
          <textarea name="students" required rows={2} maxLength={5000} placeholder={t.admin.enrollHint} aria-label={t.admin.enrollHint} />
          <button className="pill-btn small" type="submit">{t.admin.enroll}</button>
        </form>
      </div>
    </>
  );
}

// ---------------- Evaluation form ----------------
type CritRow = { id: string; content: string; sort_order: number; is_active: boolean };

async function FormTab({ t, q }: { t: Dict; q: string }) {
  const supabase = await createClient();
  const [{ data: groups }, { data: setting }] = await Promise.all([
    supabase.from('criteria_groups').select('id, name, sort_order, criteria(id, content, sort_order, is_active)').order('sort_order'),
    supabase.from('app_settings').select('value').eq('key', 'min_evaluations_to_show').maybeSingle(),
  ]);
  const list = (groups ?? []) as { id: string; name: string; criteria: CritRow[] }[];
  let n = 0;

  return (
    <>
      <p className="form-note">{t.formAdmin.help}</p>
      <form action={setMinEvaluations} className="admin-row">
        <TabInput tab="form" />
        <label htmlFor="min-eval">{t.formAdmin.min}</label>
        <input id="min-eval" name="value" type="number" min={1} max={100} defaultValue={setting?.value ?? '5'} className="num-field" />
        <button className="pill-btn small" type="submit">{t.formAdmin.saveMin}</button>
      </form>

      {list.filter((g) => g.criteria.some((c) => hit(q, c.content, g.name))).map((g) => (
        <div key={g.id} className="ws-block">
          <h3>{g.name}</h3>
          <ul className="crit-admin">
            {[...g.criteria].sort((a, b) => a.sort_order - b.sort_order).map((c) => {
              if (c.is_active) n += 1;
              return (
                // Số thứ tự vẫn đếm đủ, chỉ ẩn dòng không khớp từ khoá
                !hit(q, c.content, g.name) ? null : (
                <li key={c.id} className={c.is_active ? '' : 'muted'}>
                  <span className="crit-no">{c.is_active ? String(n).padStart(2, '0') : '—'}</span>
                  <span className="crit-text">{c.content}</span>
                  <form action={toggleCriterion}>
                    <TabInput tab="form" />
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="is_active" value={String(c.is_active)} />
                    <button className="link-btn" type="submit">
                      {c.is_active ? `${t.formAdmin.inUse} · ${t.formAdmin.hide}` : `${t.formAdmin.hidden} · ${t.formAdmin.use}`}
                    </button>
                  </form>
                </li>
                )
              );
            })}
          </ul>
        </div>
      ))}

      <form action={addCriterion} className="admin-row">
        <TabInput tab="form" />
        <select name="group_id" required aria-label={t.results.group}>
          {list.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        <input name="content" required maxLength={300} placeholder={t.formAdmin.content} aria-label={t.formAdmin.content} />
        <button className="pill-btn small" type="submit">{t.formAdmin.add}</button>
      </form>
    </>
  );
}

// ---------------- Evaluation results ----------------
type ResultRow = { avg_score: number | string; evaluation_count: number };

async function Results({ t, q }: { t: Dict; q: string }) {
  const supabase = await createClient();
  const [{ data: assignments }, { data: setting }, { data: evaluations }, sentiment] = await Promise.all([
    supabase.from('teaching_assignments').select('id, lecturers(name), subjects(code), semesters(name, is_open)'),
    supabase.from('app_settings').select('value').eq('key', 'min_evaluations_to_show').maybeSingle(),
    supabase.from('evaluations').select('assignment_id'),
    getSentimentByLecturer().catch(() => null),
  ]);
  const min = Number(setting?.value ?? 5) || 5;
  const counts = new Map<string, number>();
  (evaluations ?? []).forEach((e) => counts.set(e.assignment_id, (counts.get(e.assignment_id) ?? 0) + 1));

  const rows = await Promise.all(
    ((assignments ?? []) as unknown as AssignmentRow[])
      // Lớp của học kỳ cũ mà không có phiếu nào thì không có gì để xem
      .filter((a) => a.semesters?.is_open || counts.has(a.id))
      .filter((a) => hit(q, a.lecturers?.name, a.subjects?.code, a.semesters?.name))
      .sort(byNewest)
      .map(async (a) => {
      // Hàm SQL tự trả rỗng khi chưa đủ số phiếu tối thiểu
      const { data } = await supabase.rpc('get_assignment_results', { p_assignment_id: a.id });
      const r = (data ?? []) as ResultRow[];
      const avg = r.length ? r.reduce((s, x) => s + Number(x.avg_score), 0) / r.length : null;
      return { a, count: counts.get(a.id) ?? 0, avg };
    }),
  );

  return (
    <>
      <p className="form-note">{t.resultsAdmin.help}</p>
      <table className="data-table">
        <thead>
          <tr>
            <th>{t.resultsAdmin.assignment}</th>
            <th className="num">{t.resultsAdmin.forms}</th>
            <th className="num">{t.resultsAdmin.average}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ a, count, avg }) => (
            <tr key={a.id}>
              <td>{a.lecturers?.name} · {a.subjects?.code} · <span className="muted">{a.semesters?.name}</span></td>
              <td className="num">{count}</td>
              <td className="num">
                {avg != null ? (
                  <span className="bar-cell">
                    <span className="bar" style={{ width: `${(avg / 5) * 100}%` }} />
                    {avg.toFixed(2)}
                  </span>
                ) : (
                  <span className="muted">{fmt(t.resultsAdmin.hidden, { min })}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {sentiment && sentiment.length > 0 && (
        <div className="ws-block">
          <h3>{t.resultsAdmin.sentiment}</h3>
          <table className="data-table">
            <thead>
              <tr>
                <th>{t.resultsAdmin.lecturer}</th>
                <th className="num">{t.mod.sentiment.positive}</th>
                <th className="num">{t.mod.sentiment.neutral}</th>
                <th className="num">{t.mod.sentiment.negative}</th>
                <th className="mood-bar-h" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {sentiment.filter((s) => hit(q, s.name)).map((s) => (
                <tr key={s.name}>
                  <td>{s.name}</td>
                  <td className="num">{s.positive}</td>
                  <td className="num">{s.neutral}</td>
                  <td className="num">{s.negative}</td>
                  <td>
                    {/* Thanh tỉ lệ đơn giản bằng CSS (chưa dùng Recharts) */}
                    <span className="mood-bar" aria-hidden="true">
                      <span className="mood-positive" style={{ flex: s.positive }} />
                      <span className="mood-neutral" style={{ flex: s.neutral }} />
                      <span className="mood-negative" style={{ flex: s.negative }} />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

// ---------------- Dashboard cảm xúc bình luận ----------------
const MOODS = ['positive', 'neutral', 'negative'] as const;

async function Dashboard({ t }: { t: Dict }) {
  // Đọc bằng secret key trên server (chỉ admin tới được đây); trình duyệt chỉ nhận số đã đếm, không nhận bình luận
  const [rows, counts] = await Promise.all([
    getSentimentByLecturer().catch(() => null),
    countReviewSentiment().catch(() => null),
  ]);
  if (!rows) return <p className="form-error">{t.mod.needsKey}</p>;

  const sum = { positive: 0, neutral: 0, negative: 0 };
  rows.forEach((r) => MOODS.forEach((m) => (sum[m] += r[m])));
  const total = sum.positive + sum.neutral + sum.negative;
  if (total === 0) return <p className="empty">{t.dash.empty}</p>;

  return (
    <>
      <div className="dash-overview">
        <p className="form-note">
          {fmt(t.dash.total, { total })}
          {counts && counts.pending > 0 && ` · ${fmt(t.dash.pending, { n: counts.pending })}`}
        </p>
        <dl className="dash-tiles">
          {MOODS.map((m) => (
            <div key={m} className="dash-card">
              <dt><span className={`dash-dot ${m}`} aria-hidden="true" /> {t.mod.sentiment[m]}</dt>
              <dd>{sum[m]} <small>{Math.round((sum[m] / total) * 100)}%</small></dd>
            </div>
          ))}
        </dl>
        {/* Thanh tỉ lệ: 3 phần của cùng 1 tổng, số liệu nằm ngay ở 3 ô phía trên */}
        <div className="dash-split" aria-hidden="true">
          {MOODS.filter((m) => sum[m] > 0).map((m) => <span key={m} className={m} style={{ flex: sum[m] }} />)}
        </div>
      </div>
      <SentimentCharts rows={rows} />
      <p className="form-note"><Link href="/admin?tab=results">{t.dash.more} →</Link></p>
    </>
  );
}
