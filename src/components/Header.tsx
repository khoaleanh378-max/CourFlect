import Link from 'next/link';
import { getCurrentProfile, getCurrentUser } from '@/lib/supabase/server';
import { accountName } from '@/lib/format';
import { getDict, getTheme } from '@/i18n/server';
import { signOut } from '@/app/login/actions';
import LanguageSwitch from './LanguageSwitch';
import ThemeToggle from './ThemeToggle';

// variant "home" shows the About Us link (Figma page 1); "minimal" is logo + account (pages 2 and 3).
export default async function Header({ variant = 'minimal' }: { variant?: 'home' | 'minimal' }) {
  const [user, profile, { t }, theme] = await Promise.all([
    getCurrentUser(),
    getCurrentProfile(),
    getDict(),
    getTheme(),
  ]);

  return (
    <header className="site-header">
      <Link href="/" className="logo">CouRflect</Link>

      <div className="header-right">
        <div className="header-tools">
          <LanguageSwitch />
          <ThemeToggle theme={theme} />
        </div>

        {variant === 'home' && (
          <nav className="main-nav" aria-label="Main">
            <Link href="/about">{t.nav.about}</Link>
          </nav>
        )}

        {user ? (
          <details className="account">
            <summary>
              <span className="account-name">{accountName(user)}</span>
              <span className="avatar" aria-hidden="true" />
            </summary>
            <div className="account-menu">
              {/* Lối vào theo vai trò; mỗi trang tự kiểm tra lại quyền, RLS chặn ở DB */}
              {profile?.role === 'student' && <Link href="/evaluate">{t.account.evaluate}</Link>}
              {profile?.role === 'lecturer' && <Link href="/my-results">{t.account.results}</Link>}
              {profile?.role === 'admin' && <Link href="/admin">{t.account.admin}</Link>}
              <Link href="/account/password">{t.password.title}</Link>
              <form action={signOut}>
                <button type="submit">{t.account.signOut}</button>
              </form>
            </div>
          </details>
        ) : (
          <Link href="/login" className="account">
            <span className="account-name">{t.account.signIn}</span>
            <span className="avatar" aria-hidden="true" />
          </Link>
        )}
      </div>
    </header>
  );
}
