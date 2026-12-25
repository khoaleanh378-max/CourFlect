// src/app/me/page.tsx
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Header from '@/components/Header';
import ConsoleTop from '@/components/ConsoleTop';
import StudyYears from '@/components/StudyYears';
import { ArrowRightIcon } from '@/components/Icons';
import { getConsoleData } from '@/lib/reflect';
import { accountName } from '@/lib/format';
import { timeAgo } from '@/lib/time';
import { getCurrentProfile, getCurrentUser } from '@/lib/supabase/server';
import { fmt, plural } from '@/i18n/dictionaries';
import { isStaff } from '@/lib/roles';
import { getDict } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.console.user };
}

// Figma trang 5 "User’s Console": ảnh + tên + email, hộp bên phải (việc cần làm theo vai trò),
// "Recent Activities" = review của chính mình + phiếu đã gửi. Sinh viên có thêm mục "Sinh viên năm N": môn của từng năm.
export default async function MePage() {
  const [user, profile, { t, locale }] = await Promise.all([getCurrentUser(), getCurrentProfile(), getDict()]);
  if (!user) redirect('/login?next=/me');
  if (isStaff(profile?.role)) redirect('/admin');

  const { activity, todo, reviewCount, hasOpen, years, studyYear } = await getConsoleData();
  const role = profile?.role ?? null;
  const roleName = role ? t.console.roles[role] : t.console.roles.none;

  const aside = (
    <>
      <p className="aside-role">{roleName}</p>
      {role === 'lecturer' && (
        <Link href="/my-results" className="pill-btn small">{t.console.resultsLink} <ArrowRightIcon /></Link>
      )}
      {role === 'student' && (
        <>
          <p className="aside-title">{t.console.toDo}</p>
          {!hasOpen ? (
            <p className="form-note">{t.console.noOpen}</p>
          ) : todo.length === 0 ? (
            <p className="form-note">✓ {t.console.allDone}</p>
          ) : (
            <ul className="todo-list">
              {todo.map((c) => (
                <li key={c.id}>
                  <Link href={`/lecturers/${c.lecturerId}/reflect?subject=${c.subject.id}`}>
                    {c.lecturer} · {c.subject.name} <ArrowRightIcon />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <p className="form-note">{plural(t.console.reviewCount, reviewCount)}</p>
    </>
  );

  return (
    <div className="page">
      <Header variant="console" subtitle={t.console.user} />
      <main className="console">
        <ConsoleTop name={profile?.full_name || accountName(user)} email={user.email ?? ''} aside={aside} t={t} />

        {role === 'student' && years.length > 0 && (
          <>
            <h2 className="console-h">
              {studyYear ? fmt(t.console.studentYear, { n: studyYear }) : t.console.years}
            </h2>
            <StudyYears years={years} current={studyYear} t={t} />
          </>
        )}

        <h2 className="console-h">{t.console.recent}</h2>
        <section className="console-box">
          {activity.length === 0 ? (
            <p className="empty">{t.console.noActivity}</p>
          ) : (
            <ul className="activity">
              {activity.map((a) => (
                <li key={`${a.kind}-${a.id}`}>
                  <Link href={`/lecturers/${a.lecturerId}`}>
                    {a.kind === 'review'
                      ? fmt(t.console.reviewed, { name: a.name })
                      : fmt(t.console.evaluated, { name: a.name, subject: a.subject })}
                  </Link>
                  {a.kind === 'review' && (
                    <span className="activity-meta">
                      {a.rating} ★ · <time dateTime={a.at}>{timeAgo(a.at, locale)}</time>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
