// src/app/login/page.tsx
import type { Metadata } from 'next';
import HomeView from '@/components/HomeView';
import { LoginRouteOverlay } from '@/components/LoginOverlay';
import { safeNext } from '@/lib/format';
import { getDict } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.login.title };
}

type Props = { searchParams: Promise<{ next?: string; error?: string }> };

// /login vẫn giữ để các link ?next= cũ chạy được: vẽ trang chủ phía sau + overlay đăng nhập phía trên.
export default async function LoginPage({ searchParams }: Props) {
  const sp = await searchParams;
  return (
    <HomeView>
      <LoginRouteOverlay next={safeNext(sp.next)} confirmError={sp.error === 'confirm'} />
    </HomeView>
  );
}
