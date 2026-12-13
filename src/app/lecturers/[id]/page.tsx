import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Header from '@/components/Header';
import { LecturerImage, LecturerTop, SimilarList, SubjectsBox } from '@/components/LecturerHero';
import ReviewSection from '@/components/ReviewSection';
import { getLecturer, getLecturerStats, getMyReview, getReviews, getSimilar, getTags } from '@/lib/data';
import { getCurrentUser } from '@/lib/supabase/server';
import { getDict } from '@/i18n/server';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const [lecturer, { t }] = await Promise.all([getLecturer(id), getDict()]);
  return { title: lecturer ? lecturer.name : t.errors.lecturerMissing };
}

// Figma page 3: name + stars + tags, photo, subjects box, reviews column, "You might also know…" column.
export default async function LecturerPage({ params }: Props) {
  const { id } = await params;
  const [lecturer, { locale, t }] = await Promise.all([getLecturer(id), getDict()]);
  if (!lecturer) notFound();

  const user = await getCurrentUser();
  const signedIn = Boolean(user);

  const [stats, similar, reviews, mine, tags] = await Promise.all([
    getLecturerStats(id),
    getSimilar(lecturer),
    getReviews(id, signedIn),
    signedIn ? getMyReview(id) : Promise.resolve(null),
    getTags(),
  ]);

  return (
    <div className="page page-lecturer">
      <Header />
      <main className="lecturer-grid">
        <LecturerTop lecturer={lecturer} t={t} />
        <LecturerImage lecturer={lecturer} t={t} />
        <SubjectsBox lecturer={lecturer} t={t} />
        <ReviewSection
          lecturer={lecturer}
          stats={stats}
          reviews={reviews}
          mine={mine}
          tags={tags}
          signedIn={signedIn}
          t={t}
          locale={locale}
        />
        <SimilarList similar={similar} t={t} />
      </main>
    </div>
  );
}
