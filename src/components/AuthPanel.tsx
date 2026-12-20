'use client';

import { useActionState } from 'react';
import { signIn, type AuthState } from '@/app/login/actions';
import { useT } from '@/i18n/client';
import { ArrowRightIcon } from './Icons';

// Figma trang 2: tiêu đề "Login", 2 ô dạng viên thuốc, "Forgot password?", nút "Login →" bên phải.
// Chỉ có đăng nhập: tài khoản do admin cấp, không có tự đăng ký.
export default function AuthPanel({ next, confirmError }: { next: string; confirmError: boolean }) {
  const { t } = useT();
  const [state, action, pending] = useActionState<AuthState, FormData>(signIn, {});

  return (
    <form action={action} className="login-form">
      <h1>{t.login.title}</h1>
      {confirmError && <p className="form-error" role="alert">{t.auth.confirmError}</p>}
      <input type="hidden" name="next" value={next} />

      <label htmlFor="email">{t.login.username}</label>
      <input
        id="email"
        name="email"
        type="email"
        required
        autoComplete="username"
        placeholder={t.login.usernameHint}
        className="pill-input"
      />
      <label htmlFor="password">{t.login.password}</label>
      <input id="password" name="password" type="password" required autoComplete="current-password" className="pill-input" />

      {/* Không có tự đặt lại mật khẩu: admin cấp lại (xem trang admin) */}
      <details className="forgot">
        <summary>{t.login.forgot}</summary>
        <p>{t.login.forgotHelp}</p>
      </details>

      {state.error && <p className="form-error" role="alert">{state.error}</p>}

      <button className="pill-btn login-submit" type="submit" disabled={pending}>
        {pending ? t.auth.wait : t.login.submit}
        <ArrowRightIcon />
      </button>
    </form>
  );
}
