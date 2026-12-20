// src/components/PasswordForm.tsx
'use client';

import { useActionState } from 'react';
import { changePassword, type PasswordState } from '@/app/account/password/actions';
import { useT } from '@/i18n/client';

export default function PasswordForm({ email }: { email: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState<PasswordState, FormData>(changePassword, {});
  if (state.ok) return <p className="form-note" role="status">{t.password.done}</p>;
  return (
    <form action={action}>
      {/* Ô ẩn để trình quản lý mật khẩu biết đang đổi cho tài khoản nào */}
      <input type="text" name="username" value={email} autoComplete="username" readOnly hidden />
      <label htmlFor="current">{t.password.current}</label>
      <input id="current" name="current" type="password" required autoComplete="current-password" />
      <label htmlFor="next">{t.password.next}</label>
      <input id="next" name="next" type="password" required minLength={8} autoComplete="new-password" />
      <label htmlFor="confirm">{t.password.confirm}</label>
      <input id="confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" />
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <button className="btn" type="submit" disabled={pending}>
        {pending ? t.auth.wait : t.password.save}
      </button>
    </form>
  );
}
