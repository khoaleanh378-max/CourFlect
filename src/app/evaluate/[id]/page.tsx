import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import Header from '@/components/Header';
import CriteriaForm, { type CriteriaGroup } from '@/components/CriteriaForm';
import { createClient, getCurrentProfile } from '@/lib/supabase/server';
import { getDict } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.evaluate.title };
}

type Props = { params: Promise<{ id: string }> };

type GroupRow = {
  id: string;
  name: string;
  sort_order: number;
  criteria: { id: string; content: string; sort_order: number; is_active: boolean }[];
};

// Trang chấm điểm 1 phân công: 6 nhóm / 17 tiêu chí, mỗi tiêu chí 1–5 + góp ý.
export default async function EvaluateAssignment({ params }: Props) {
  const [{ id }, { t }, profile] = await Promise.all([params, getDict(), getCurrentProfile()]);
  if (!profile) redirect(`/login?next=/evaluate/${id}`);
  if (profile.role !== 'student') redirect('/');
  if (!z.string().uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const [{ data: assignment }, { data: groups }, { data: done }] = await Promise.all([
    supabase
      .from('teaching_assignments')
      .select('id, lecturers(name), subjects(code, name), semesters(name, is_open)')
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('criteria_groups')
      .select('id, name, sort_order, criteria(id, content, sort_order, is_active)')
      .order('sort_order'),
    supabase.from('evaluation_participations').select('assignment_id').eq('assignment_id', id),
  ]);
  if (!assignment) notFound();

  const a = assignment as unknown as {
    id: string;
    lecturers: { name: string } | null;
    subjects: { code: string; name: string } | null;
    semesters: { name: string; is_open: boolean } | null;
  };

  // Chỉ giữ tiêu chí đang dùng, sắp theo thứ tự trong bảng tiêu chí
  const cleanGroups: CriteriaGroup[] = ((groups ?? []) as GroupRow[])
    .map((g) => ({
      id: g.id,
      name: g.name,
      criteria: g.criteria
        .filter((c) => c.is_active)
        .sort((x, y) => x.sort_order - y.sort_order)
        .map((c) => ({ id: c.id, content: c.content })),
    }))
    .filter((g) => g.criteria.length > 0);

  const already = (done ?? []).length > 0;
  const open = a.semesters?.is_open ?? false;

  return (
    <div className="page">
      <Header />
      <main className="page-message page-wide">
        <p><Link href="/evaluate">← {t.evaluate.back}</Link></p>
        <h1>{a.lecturers?.name}</h1>
        <p className="form-note">
          {a.subjects?.code} {a.subjects?.name} · {a.semesters?.name}
        </p>

        {already ? (
          <p className="form-note">✓ {t.evaluate.already}</p>
        ) : !open ? (
          <p className="form-error">{t.evaluate.closed}</p>
        ) : (
          <CriteriaForm assignmentId={a.id} groups={cleanGroups} />
        )}
      </main>
    </div>
  );
}
