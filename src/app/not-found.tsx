import Link from 'next/link';
import Header from '@/components/Header';
import { getDict } from '@/i18n/server';

export default async function NotFound() {
  const { t } = await getDict();
  return (
    <div className="page">
      <Header variant="home" />
      <main className="page-message">
        <h1>{t.notFound.title}</h1>
        <p><Link href="/reflect">{t.notFound.browse}</Link></p>
      </main>
    </div>
  );
}
