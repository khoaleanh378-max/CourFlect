import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Header from '@/components/Header';
import { createClient, getCurrentProfile } from '@/lib/supabase/server';
import { getDict } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.evaluate.title };
}

type Row = {
  id: string;
  lecturers: { name: string; department: string | null } | null;
  subjects: { code: string; name: string } | null;
  semesters: { name: string; is_open: boolean } | null;
};

type Props = { searchParams: Promise<{ sent?: string }> };

// Danh sách phân công (giảng viên + môn) thuộc học kỳ đang mở để sinh viên chấm theo 17 tiêu chí.
export default async function EvaluateList({ searchParams }: Props) {
  const [sp, { t }, profile] = await Promise.all([searchParams, getDict(), getCurrentProfile()]);
  if (!profile) redirect('/login?next=/evaluate');
  if (profile.role !== 'student') redirect('/');

  const supabase = await createClient();
  // semesters!inner + filter: chỉ lấy phân công của học kỳ đang mở
  const [{ data, error }, { data: done }] = await Promise.all([
    supabase
      .from('teaching_assignments')
      .select('id, lecturers(name, department), subjects(code, name), semesters!inner(name, is_open)')
      .eq('semesters.is_open', true),
    // RLS chỉ trả về lượt tham gia của chính sinh viên này (bảng tách khỏi nội dung phiếu)
    supabase.from('evaluation_participations').select('assignment_id'),
  ]);
  const rows = ((data ?? []) as unknown as Row[]).sort((a, b) =>
    (a.lecturers?.name ?? '').localeCompare(b.lecturers?.name ?? '', 'vi'),
  );
  const doneIds = new Set((done ?? []).map((d) => d.assignment_id as string));

  return (
    <div className="page">
      <Header />
      <main className="page-message page-wide">
        <h1>{t.evaluate.title}</h1>
        <p className="form-note">{t.evaluate.intro}</p>
        {sp.sent && <p className="form-note eval-sent" role="status">{t.evaluate.sent}</p>}
        {error && <p className="form-error" role="alert">{t.evaluate.failed}</p>}

        {rows.length === 0 ? (
          <p className="empty">{t.evaluate.none}</p>
        ) : (
          <ul className="eval-list">
            {rows.map((a) => (
              <li key={a.id} className="eval-item">
                <div>
                  <p className="eval-name">{a.lecturers?.name}</p>
                  <p className="form-note">
                    {a.subjects?.code} {a.subjects?.name} · {a.semesters?.name}
                  </p>
                </div>
                {doneIds.has(a.id) ? (
                  <span className="eval-done">✓ {t.evaluate.done}</span>
                ) : (
                  <Link href={`/evaluate/${a.id}`} className="btn">{t.evaluate.start}</Link>
                )}
              </li>
            ))}
          </ul>
        )}

        <p className="form-note">🔒 {t.evaluate.anonymous}</p>
      </main>
    </div>
  );
}
