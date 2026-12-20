import Link from 'next/link';
import type { Dict } from '@/i18n/dictionaries';
import { ArrowLeftIcon } from './Icons';

// Phần đầu trang 5 và 8: Back, ảnh người dùng (chưa có ảnh riêng → ảnh mặc định), tên, email, (nhãn vai trò).
export default function ConsoleTop({
  name,
  email,
  badge,
  aside,
  t,
}: {
  name: string;
  email: string;
  badge?: string;
  aside?: React.ReactNode;
  t: Dict;
}) {
  return (
    <>
      <Link href="/" className="back-link"><ArrowLeftIcon /> {t.console.back}</Link>
      <section className="console-top">
        <div className="console-avatar">
          {/* Bảng profiles chưa có ảnh/giới tính → dùng ảnh mặc định trung tính */}
          <img src="/avatars/neutral.svg" alt="" />
        </div>
        <div className="console-who">
          <h1>
            {badge && <span className="role-badge">{badge}</span>}
            {name}
          </h1>
          <p>{email}</p>
        </div>
        {aside && <div className="console-aside">{aside}</div>}
      </section>
    </>
  );
}
