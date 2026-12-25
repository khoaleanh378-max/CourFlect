// src/components/StudyYears.tsx
import Link from 'next/link';
import type { StudyYear, YearClass } from '@/lib/reflect';
import { fmt, plural, type Dict } from '@/i18n/dictionaries';
import { ArrowRightIcon, TriangleIcon } from './Icons';

// Trang cá nhân: mỗi năm học 1 khung đóng/mở (năm đang học mở sẵn), trong đó là các môn của năm,
// học với ai, học kỳ nào và nút tới đúng phần cần làm: điền phiếu, hoặc nhận xét nếu đã gửi phiếu / môn đã học xong.
export default function StudyYears({ years, current, t }: { years: StudyYear[]; current: number | null; t: Dict }) {
  // Quá năm 4 hoặc không rõ khoá → mở năm gần nhất có lớp
  const opened = years.some((y) => y.year === current)
    ? current
    : years.findLast((y) => y.subjects.some((s) => s.classes.length > 0))?.year;

  return (
    <div className="years">
      {years.map((y) => (
        <details key={y.year ?? 'other'} className="year" open={y.year === opened}>
          <summary>
            <TriangleIcon className="chev" />
            {y.year ? fmt(t.console.year, { n: y.year }) : t.console.yearOther}
            {y.year !== null && y.year === current && <span className="year-now">{t.console.yearNow}</span>}
            <span className="year-count">{plural(t.console.subjectCount, y.subjects.length)}</span>
          </summary>
          <ul className="year-list">
            {y.subjects.map(({ subject, classes }) => (
              <li key={subject.id}>
                <span className="year-subject">{subject.name}</span>
                {classes.length === 0 ? (
                  <span className="muted">{t.console.status.none}</span>
                ) : (
                  <ul className="year-classes">
                    {classes.map((c) => <ClassRow key={c.id} c={c} t={t} />)}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}

function ClassRow({ c, t }: { c: YearClass; t: Dict }) {
  const form = c.when === 'now' && !c.sent; // còn phiếu tiêu chí phải điền
  return (
    <li>
      <span>
        <Link href={`/lecturers/${c.lecturerId}`}>{c.lecturer}</Link> <span className="activity-meta">{c.semester}</span>
      </span>
      <span className="activity-meta">{c.sent ? `✓ ${t.console.status.sent}` : t.console.status[c.when]}</span>
      {c.when !== 'next' && (
        <Link href={`/lecturers/${c.lecturerId}/reflect?subject=${c.subject.id}`} className="pill-btn small">
          {form ? t.console.doForm : c.reviewed ? t.console.editReview : t.console.doReview} <ArrowRightIcon />
        </Link>
      )}
    </li>
  );
}
