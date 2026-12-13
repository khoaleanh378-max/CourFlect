import Link from 'next/link';
import Header from '@/components/Header';
import { ArrowRightIcon } from '@/components/Icons';
import { getDict } from '@/i18n/server';

// Figma page 1: gradient background, headline + Start Reflect pill, decorative rounded squares, tagline.
export default async function Home() {
  const { t } = await getDict();

  return (
    <div className="home">
      <Header variant="home" />

      <div className="home-art" aria-hidden="true">
        <span className="shape g1 s-l1" />
        <span className="shape g2 s-l2" />
        <span className="shape dark s-l3" />
        <span className="shape g1 s-r1" />
        <span className="shape dark s-r2" />
      </div>

      <section className="home-hero">
        <h1>{t.home.hero}</h1>
        <Link href="/reflect" className="start">
          {t.home.start}
          <ArrowRightIcon />
        </Link>
      </section>

      <p className="home-tagline">{t.home.tagline}</p>
    </div>
  );
}
