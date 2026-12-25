// src/components/PendingButton.tsx
'use client';

import { useFormStatus } from 'react-dom';

// Nút gửi form có vòng xoay: server action đang chạy thì khoá nút và đổi chữ, để biết là web đang làm và khỏi bấm lần nữa.
// useFormStatus chỉ thấy <form> bao bên ngoài component này, nên phải đặt nút BÊN TRONG form.
export default function PendingButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={`pill-btn small${pending ? ' busy' : ''}`} type="submit" disabled={pending}>
      {pending && <span className="spinner" aria-hidden="true" />}
      {pending ? pendingLabel : label}
    </button>
  );
}
