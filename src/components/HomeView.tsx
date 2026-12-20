// src/components/HomeView.tsx
import Link from 'next/link';
import Header from '@/components/Header';
import { ArrowRightIcon } from '@/components/Icons';
import { getDict } from '@/i18n/server';

// Figma trang 1: nền chuyển màu, tiêu đề + nút Start Reflect, các khối vuông trang trí, khẩu hiệu.
// Tách ra để trang /login vẽ trang chủ phía sau overlay đăng nhập.
export default async function HomeView({ children }: { children?: React.ReactNode }) {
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
      {children}
    </div>
  );
}
