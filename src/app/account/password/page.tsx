// src/app/account/password/page.tsx
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import Header from '@/components/Header';
import BackLink from '@/components/BackLink';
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
  const first = Boolean(sp.first);
  const next = safeNext(sp.next);

  return (
    <div className="page">
      {/* Lần đầu: phía trên chỉ còn logo, không có nút tài khoản và Quay lại. Muốn bỏ qua thì bấm "Để lần sau" ở cuối */}
      <Header variant={first ? 'bare' : 'default'} />
      <main className="auth">
        {!first && <BackLink href={next} label={t.nav.back} />}
        <h1>{t.password.title}</h1>
        {first && <p className="form-note" role="status">{t.password.first}</p>}
        <PasswordForm email={user.email ?? ''} laterHref={first ? next : undefined} />
      </main>
    </div>
  );
}
