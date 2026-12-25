import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Header from '@/components/Header';
import { LecturerImage, LecturerTop, SimilarList, SubjectsBox } from '@/components/LecturerHero';
import ReviewSection from '@/components/ReviewSection';
import { getLecturer, getLecturerStats, getMyReview, getReviews, getSimilar } from '@/lib/data';
import { getCurrentProfile, getCurrentUser } from '@/lib/supabase/server';
import { getReflectSubjects } from '@/lib/reflect';
import { getDict } from '@/i18n/server';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const [lecturer, { t }] = await Promise.all([getLecturer(id), getDict()]);
  return { title: lecturer ? lecturer.name : t.errors.lecturerMissing };
}

// Figma trang 4: Back, tên + sao + tag, ảnh bên phải, hộp môn học, cột review, cột "You might have also know…".
export default async function LecturerPage({ params, searchParams }: Props) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [lecturer, { locale, t }] = await Promise.all([getLecturer(id), getDict()]);
  if (!lecturer) notFound();

  const [user, profile] = await Promise.all([getCurrentUser(), getCurrentProfile()]);
  const signedIn = Boolean(user);

  const [stats, similar, reviews, mine, reflect] = await Promise.all([
    getLecturerStats(id),
    getSimilar(lecturer),
    getReviews(id, signedIn),
    signedIn ? getMyReview(id) : Promise.resolve(null),
    signedIn ? getReflectSubjects(id) : Promise.resolve(null),
  ]);

  return (
    <div className="page page-lecturer">
      <Header />
      <main className="lecturer-grid">
        {sp.sent && <p className="flash" role="status">{t.flow.sent}</p>}
        <LecturerTop lecturer={lecturer} t={t} />
        <LecturerImage lecturer={lecturer} t={t} />
        <SubjectsBox lecturer={lecturer} t={t} />
        <ReviewSection lecturer={lecturer} mySubjects={reflect?.subjects ?? []} isStudent={profile?.role === 'student'} stats={stats} reviews={reviews} mine={mine} signedIn={signedIn} t={t} locale={locale} />
        <SimilarList similar={similar} t={t} />
      </main>
    </div>
  );
}
