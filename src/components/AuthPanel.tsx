'use client';

import { useActionState } from 'react';
import { signIn, type AuthState } from '@/app/login/actions';
import { useT } from '@/i18n/client';

function Feedback({ state }: { state: AuthState }) {
  return (
    <>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      {state.notice && <p className="form-note" role="status">{state.notice}</p>}
    </>
  );
}

function SignInForm({ next }: { next: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState<AuthState, FormData>(signIn, {});
  return (
    <form action={action}>
      <input type="hidden" name="next" value={next} />
      <label htmlFor="email">{t.auth.email}</label>
      <input id="email" name="email" type="email" required autoComplete="email" placeholder="dhexample@student.stu.edu.vn" />
      <label htmlFor="password">{t.auth.password}</label>
      <input id="password" name="password" type="password" required autoComplete="current-password" />
      <Feedback state={state} />
      <button className="btn" type="submit" disabled={pending}>
        {pending ? t.auth.wait : t.auth.signIn}
      </button>
    </form>
  );
}

// Chỉ có form đăng nhập: không ai tự tạo tài khoản, tài khoản do admin cấp.
export default function AuthPanel({ next, confirmError }: { next: string; confirmError: boolean }) {
  const { t } = useT();
  return (
    <>
      <h1>{t.auth.signIn}</h1>
      {confirmError && <p className="form-error" role="alert">{t.auth.confirmError}</p>}
      <SignInForm next={next} />
      <p className="form-note">{t.auth.provided}</p>
    </>
  );
}
