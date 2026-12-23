// src/components/BackLink.tsx
import Link from 'next/link';
import { ArrowLeftIcon } from './Icons';

// Nút "← Quay lại" dùng chung cho mọi trang (cùng 1 kiểu như Figma trang 4, 5, 8).
// href cố định thay vì history.back(): mở link trực tiếp (không có lịch sử) vẫn quay về đúng chỗ.
export default function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="back-link">
      <ArrowLeftIcon /> {label}
    </Link>
  );
}
