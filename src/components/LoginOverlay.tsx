// src/components/LoginOverlay.tsx
'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import AuthPanel from './AuthPanel';
import { useT } from '@/i18n/client';

// Khung đăng nhập dạng lớp phủ (overlay) nổi trên trang hiện tại, thay cho cả 1 trang riêng.
// Dùng thẻ <dialog> gốc của trình duyệt: showModal() tự khoá nền, giữ focus bên trong, Esc để đóng.
export function LoginDialog({
  next,
  confirmError = false,
  onClose,
}: {
  next: string;
  confirmError?: boolean;
  onClose: () => void;
}) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className="login-overlay"
      aria-labelledby="login-title"
      onClose={onClose}
      // Bấm ra vùng nền tối (chính thẻ dialog, không phải thẻ con) → đóng
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="login-card">
        <button type="button" className="login-close" aria-label={t.login.close} onClick={() => ref.current?.close()}>
          ×
        </button>
        <AuthPanel next={next} confirmError={confirmError} />
      </div>
    </dialog>
  );
}

// Nút "Sign in" ở header: mở overlay ngay tại trang đang xem, đăng nhập xong quay lại đúng trang đó.
export function SignInButton({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const next = pathname === '/login' ? '/' : pathname + (search ? `?${search}` : '');
  return (
    <>
      <button type="button" className="account" onClick={() => setOpen(true)}>
        {children}
      </button>
      {open && <LoginDialog next={next} onClose={() => setOpen(false)} />}
    </>
  );
}

// Dùng cho đường dẫn /login (link cũ, redirect từ trang cần đăng nhập): đóng overlay → về trang chủ.
export function LoginRouteOverlay({ next, confirmError }: { next: string; confirmError: boolean }) {
  const router = useRouter();
  return <LoginDialog next={next} confirmError={confirmError} onClose={() => router.push('/')} />;
}
