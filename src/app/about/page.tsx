import type { Metadata } from 'next';
import Header from '@/components/Header';
import BackLink from '@/components/BackLink';
import { getDict } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.nav.about };
}

export default async function About() {
  const { t } = await getDict();
  return (
    <div className="page">
      <Header variant="home" />
      <main className="page-message">
        <BackLink href="/" label={t.nav.back} />
        <h1>{t.about.title}</h1>
        {/* Replace with your project's aim, ethics notes and contact details (in en.about / vi.about). */}
        <p>{t.about.p1}</p>
        <p>{t.about.p2}</p>
      </main>
    </div>
  );
}
