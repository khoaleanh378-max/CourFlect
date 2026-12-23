import type { Metadata } from 'next';
import './globals.css';
import MirrorEffects from '@/components/MirrorEffects';
import AutoCloseMenus from '@/components/AutoCloseMenus';
import { I18nProvider } from '@/i18n/client';
import { getDict, getTheme } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return {
    title: { default: 'CouRflect', template: '%s | CouRflect' },
    description: t.meta.description,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [{ locale, t }, theme] = await Promise.all([getDict(), getTheme()]);

  return (
    // data-theme is only set when the user chose a theme; otherwise CSS follows the system setting.
    <html lang={locale} data-theme={theme === 'system' ? undefined : theme} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Manrope:wght@300;400;700&display=swap&subset=latin,latin-ext,vietnamese"
          rel="stylesheet"
        />
      </head>
      <body>
        <I18nProvider locale={locale} dict={t}>
          <MirrorEffects />
          <AutoCloseMenus />
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
