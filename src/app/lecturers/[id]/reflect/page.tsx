// src/app/lecturers/[id]/reflect/page.tsx
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import Header from '@/components/Header';
import EvaluationForm from '@/components/EvaluationForm';
import ReviewForm from '@/components/ReviewForm';
import { ReflectHero } from '@/components/ReflectHero';
import BackLink from '@/components/BackLink';
import { getLecturer, getMyReview, getTags } from '@/lib/data';
import { getCriteriaGroups, getReflectSubjects, hasEvaluated } from '@/lib/reflect';
import { getCurrentProfile } from '@/lib/supabase/server';
import { getDict } from '@/i18n/server';
import { ArrowRightIcon } from '@/components/Icons';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.flow.title };
}

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ subject?: string; step?: string; sent?: string }>;
};

// Figma trang 6 + 7, là 2 phần RIÊNG: phiếu đánh giá (ẩn danh, gửi riêng) và nhận xét (gửi riêng).
// Mặc định mở phiếu nếu sinh viên còn phải điền (môn có phân công ở học kỳ đang mở, chưa gửi);
// ?step=review mở thẳng phần nhận xét.
export default async function ReflectPage({ params, searchParams }: Props) {
  const [{ id }, sp, { t }] = await Promise.all([params, searchParams, getDict()]);
  const lecturer = await getLecturer(id);
  if (!lecturer) notFound();

  const profile = await getCurrentProfile();
  const back = `/lecturers/${id}/reflect${sp.subject ? `?subject=${encodeURIComponent(sp.subject)}` : ''}`;
  if (!profile) redirect(`/login?next=${encodeURIComponent(back)}`);

  // Môn hợp lệ = môn giảng viên dạy hoặc có phân công ở học kỳ đang mở. Chỉ 1 môn thì chọn luôn.
  const { subjects, open } = await getReflectSubjects(lecturer);
  const subject = subjects.find((s) => s.id === sp.subject) ?? (subjects.length === 1 ? subjects[0] : null);

  // Nhiều môn mà chưa chọn → hỏi môn trước
  if (!subject && subjects.length > 1) {
    return (
      <div className="page">
        <Header variant="bare" />
        <main className="flow">
          <BackLink href={`/lecturers/${id}`} label={t.nav.back} />
          <p className="flow-kicker">{t.flow.current}</p>
          <ReflectHero lecturer={lecturer} subject={null} t={t} hideSubject />
          <section className="flow-choose">
            <h2>{t.flow.chooseSubject}</h2>
            <div className="flow-choose-list">
              {subjects.map((s) => (
                <Link key={s.id} href={`/lecturers/${id}/reflect?subject=${s.id}`} className="pill-btn">
                  {s.name} <ArrowRightIcon />
                </Link>
              ))}
            </div>
          </section>
        </main>
      </div>
    );
  }

  const isStudent = profile.role === 'student';
  const assignmentId = subject ? (open.find((a) => a.subject.id === subject.id)?.id ?? null) : null;
  const evaluated = isStudent && assignmentId ? await hasEvaluated(assignmentId) : false;
  const showForm = Boolean(isStudent && assignmentId && !evaluated);

  const wantReview = sp.step === 'review' || !showForm;
  const [groups, tags, mine] = await Promise.all([
    !wantReview ? getCriteriaGroups() : Promise.resolve([]),
    wantReview ? getTags() : Promise.resolve([]),
    wantReview ? getMyReview(id) : Promise.resolve(null),
  ]);
  const base = `/lecturers/${id}/reflect?subject=${subject?.id ?? ''}`;

  // Ghi chú ở phần nhận xét (chỉ cho sinh viên): vì sao không có phiếu. Vừa gửi phiếu thì không ghi gì.
  const note = sp.sent || showForm || !isStudent ? null : evaluated ? t.flow.evaluated : t.flow.noForm;

  return (
    <div className="page">
      <Header variant="bare" />
      <main className="flow">
        <BackLink href={`/lecturers/${id}`} label={t.nav.back} />
        <p className="flow-kicker">{t.flow.current}</p>
        {!wantReview && subject && assignmentId ? (
          <>
            {/* Phiếu đánh giá là cho giảng viên nói chung → không hiện môn */}
            <ReflectHero lecturer={lecturer} subject={null} t={t} hideSubject />
            <EvaluationForm
              lecturerId={id}
              subjectId={subject.id}
              assignmentId={assignmentId}
              groups={groups}
              skipHref={`${base}&step=review`}
            />
          </>
        ) : (
          <div className="review-sheet">
            <ReflectHero lecturer={lecturer} subject={subject} t={t} compact />
            {note && <p className="form-note" role="status">{note}</p>}
            {showForm && !sp.sent && (
              <p className="form-note">
                {t.flow.formPending} <Link href={base}>{t.flow.toForm} →</Link>
              </p>
            )}
            <ReviewForm
              lecturerId={id}
              // submit_review chỉ nhận môn có trong lecturer_subjects; môn chỉ có phân công thì để trống môn
              subjectId={subject && lecturer.subjects.some((s) => s.id === subject.id) ? subject.id : null}
              tags={tags}
              mine={mine}
            />
          </div>
        )}
      </main>
    </div>
  );
}
