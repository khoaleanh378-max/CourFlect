import Link from 'next/link';
import { Suspense } from 'react';
import { SignInButton } from './LoginOverlay';
import { getCurrentProfile, getCurrentUser } from '@/lib/supabase/server';
import { accountName } from '@/lib/format';
import { isStaff } from '@/lib/roles';
import { getDict, getTheme } from '@/i18n/server';
import { signOut } from '@/app/login/actions';
import LanguageSwitch from './LanguageSwitch';
import ThemeToggle from './ThemeToggle';

// Các kiểu header trong Figma:
//  - "home": logo + About Us + AccountName (trang 1)
//  - "default": logo + AccountName (trang Reflect, trang giảng viên)
//  - "bare": chỉ logo (luồng đánh giá, trang 6–7)
//  - "console": logo ở giữa + dòng phụ "User’s Console" / "Admin’s Console" (trang 5, 8)
type Variant = 'home' | 'default' | 'bare' | 'console';

export default async function Header({ variant = 'default', subtitle }: { variant?: Variant; subtitle?: string }) {
  if (variant === 'console') {
    return (
      <header className="site-header console-header">
        <Link href="/" className="logo">CouRflect</Link>
        {subtitle && <p className="console-sub">{subtitle}</p>}
      </header>
    );
  }
  if (variant === 'bare') {
    return (
      <header className="site-header">
        <Link href="/" className="logo">CouRflect</Link>
      </header>
    );
  }
  return <FullHeader home={variant === 'home'} />;
}

async function FullHeader({ home }: { home: boolean }) {
  const [user, profile, { t }, theme] = await Promise.all([
    getCurrentUser(),
    getCurrentProfile(),
    getDict(),
    getTheme(),
  ]);
  const consoleHref = isStaff(profile?.role) ? '/admin' : '/me';

  return (
    <header className="site-header">
      <Link href="/" className="logo">CouRflect</Link>

      <div className="header-right">
        {home && (
          <nav className="main-nav" aria-label="Main">
            <Link href="/about">{t.nav.about}</Link>
          </nav>
        )}

        {user ? (
          <details className="account" data-autoclose>
            <summary>
              <span className="account-name">{accountName(user)}</span>
              <span className="avatar" aria-hidden="true" />
            </summary>
            <div className="account-menu">
              {/* Lối vào theo vai trò; mỗi trang tự kiểm tra lại quyền, RLS chặn ở DB */}
              <Link href={consoleHref}>
                {isStaff(profile?.role) ? t.account.adminConsole : t.account.console}
              </Link>
              {profile?.role === 'lecturer' && <Link href="/my-results">{t.account.results}</Link>}
              <Link href="/account/password">{t.password.title}</Link>
              <div className="menu-prefs">
                <LanguageSwitch />
                <ThemeToggle theme={theme} />
              </div>
              <form action={signOut}>
                <button type="submit">{t.account.signOut}</button>
              </form>
            </div>
          </details>
        ) : (
          <>
            <div className="menu-prefs guest">
              <LanguageSwitch />
              <ThemeToggle theme={theme} />
            </div>
            {/* Suspense vì SignInButton đọc useSearchParams */}
            <Suspense fallback={<Link href="/login" className="account"><span className="account-name">{t.account.signIn}</span><span className="avatar" aria-hidden="true" /></Link>}>
              <SignInButton>
                <span className="account-name">{t.account.signIn}</span>
                <span className="avatar" aria-hidden="true" />
              </SignInButton>
            </Suspense>
          </>
        )}
      </div>
    </header>
  );
}
