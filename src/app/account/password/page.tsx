// src/app/account/password/page.tsx
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Header from '@/components/Header';
import PasswordForm from '@/components/PasswordForm';
import { getCurrentUser } from '@/lib/supabase/server';
import { safeNext } from '@/lib/format';
import { getDict } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.password.title };
}

type Props = { searchParams: Promise<{ first?: string; next?: string }> };

// Đổi mật khẩu, dùng cho mọi vai trò. ?first=1: vừa đăng nhập bằng mật khẩu mặc định.
export default async function PasswordPage({ searchParams }: Props) {
  const [sp, { t }, user] = await Promise.all([searchParams, getDict(), getCurrentUser()]);
  if (!user) redirect('/login?next=/account/password');

  return (
    <div className="page">
      <Header />
      <main className="auth">
        <h1>{t.password.title}</h1>
        {sp.first && <p className="form-note" role="status">{t.password.first}</p>}
        <PasswordForm email={user.email ?? ''} />
        <p className="form-note"><Link href={safeNext(sp.next)}>{sp.first ? t.password.later : t.password.back}</Link></p>
      </main>
    </div>
  );
}
