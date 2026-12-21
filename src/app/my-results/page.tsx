import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import Header from '@/components/Header';
import BackLink from '@/components/BackLink';
import { createClient, getCurrentProfile } from '@/lib/supabase/server';
import { fmt, plural } from '@/i18n/dictionaries';
import { getDict } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.results.title };
}

type ResultRow = { group_name: string; criterion: string; avg_score: number | string; evaluation_count: number };
type Assignment = { id: string; subjects: { code: string; name: string } | null; semesters: { name: string } | null };

// Giảng viên chỉ xem kết quả TỔNG HỢP của chính mình. Hàm SQL get_assignment_results tự kiểm tra quyền
// và trả rỗng khi chưa đủ số phiếu tối thiểu (app_settings.min_evaluations_to_show, mặc định 5).
export default async function MyResults() {
  const [{ t }, profile] = await Promise.all([getDict(), getCurrentProfile()]);
  if (!profile) redirect('/login?next=/my-results');
  if (profile.role !== 'lecturer') redirect('/');

  const supabase = await createClient();
  const [{ data: assignmentData }, { data: setting }] = await Promise.all([
    profile.lecturer_id
      ? supabase
          .from('teaching_assignments')
          .select('id, subjects(code, name), semesters(name)')
          .eq('lecturer_id', profile.lecturer_id)
      : Promise.resolve({ data: [] }),
    supabase.from('app_settings').select('value').eq('key', 'min_evaluations_to_show').maybeSingle(),
  ]);
  const min = Number(setting?.value ?? 5) || 5;
  const assignments = (assignmentData ?? []) as unknown as Assignment[];

  const results = await Promise.all(
    assignments.map(async (a) => {
      const { data, error } = await supabase.rpc('get_assignment_results', { p_assignment_id: a.id });
      return { a, rows: (data ?? []) as ResultRow[], error };
    }),
  );

  return (
    <div className="page">
      <Header />
      <main className="page-message page-wide">
        <BackLink href="/me" label={t.nav.back} />
        <h1>{t.results.title}</h1>
        {!profile.lecturer_id && <p className="form-error">{t.results.notLinked}</p>}
        {profile.lecturer_id && results.length === 0 && <p className="empty">{t.results.none}</p>}

        {results.map(({ a, rows, error }) => {
          const overall = rows.length
            ? rows.reduce((s, r) => s + Number(r.avg_score), 0) / rows.length
            : null;
          return (
            <section key={a.id} className="panel-box">
              <h2>
                {a.subjects?.name} · {a.semesters?.name}
              </h2>
              {error && <p className="form-error">{error.message}</p>}
              {!error && rows.length === 0 && <p className="form-note">{fmt(t.results.hidden, { min })}</p>}
              {rows.length > 0 && (
                <>
                  <p className="form-note">
                    {fmt(t.results.overall, { avg: overall!.toFixed(2) })} ·{' '}
                    {plural(t.results.count, Number(rows[0].evaluation_count))}
                  </p>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t.results.group}</th>
                        <th>{t.results.criterion}</th>
                        <th className="num">{t.results.average}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.criterion}>
                          <td className="muted">{r.group_name}</td>
                          <td>{r.criterion}</td>
                          <td className="num">{Number(r.avg_score).toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </section>
          );
        })}
      </main>
    </div>
  );
}
