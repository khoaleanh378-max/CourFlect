import type { Metadata } from 'next';
import Header from '@/components/Header';
import AuthPanel from '@/components/AuthPanel';
import { safeNext } from '@/lib/format';
import { getDict } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.auth.signIn };
}

type Props = { searchParams: Promise<{ next?: string; error?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const sp = await searchParams;
  return (
    <div className="page">
      <Header />
      <main className="auth">
        <AuthPanel next={safeNext(sp.next)} confirmError={sp.error === 'confirm'} />
      </main>
    </div>
  );
}
