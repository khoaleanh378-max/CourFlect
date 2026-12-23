// src/components/NewAdminForm.tsx
'use client';

import { useActionState } from 'react';
import { createAdminAccount, type NewAdminState } from '@/app/admin/owner-actions';
import { ADMIN_EMAIL_DOMAIN } from '@/lib/roles';
import { useT } from '@/i18n/client';

// Form tạo admin (chỉ owner thấy). Là client component để hiện mật khẩu tạm 1 lần rồi mất khi rời trang.
export default function NewAdminForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState<NewAdminState, FormData>(createAdminAccount, {});
  return (
    <>
      <form action={action} className="admin-row">
        <input
          name="username"
          required
          minLength={3}
          maxLength={30}
          autoComplete="off"
          autoCapitalize="none"
          placeholder={t.owner.username}
          aria-label={t.owner.username}
        />
        <span>@{ADMIN_EMAIL_DOMAIN}</span>
        <button className="pill-btn small" type="submit" disabled={pending}>
          {pending ? t.auth.wait : t.owner.create}
        </button>
      </form>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      {state.created && (
        <div className="new-admin" role="status">
          <strong>{t.owner.created}</strong>
          <span>{t.login.username}: <code>{state.created.email}</code></span>
          <span>{t.owner.tempPassword}: <code>{state.created.password}</code></span>
          <span className="form-note">{t.owner.once}</span>
        </div>
      )}
    </>
  );
}
