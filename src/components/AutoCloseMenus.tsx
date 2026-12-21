// src/components/AutoCloseMenus.tsx
'use client';

import { useEffect } from 'react';

// Menu làm bằng <details data-autoclose> (bộ lọc trang Reflect, menu tài khoản) tự đóng khi
// bấm ra ngoài hoặc nhấn Esc. <details> không tự làm việc này nên cần 1 listener chung cho cả trang.
export default function AutoCloseMenus() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as Node;
      document.querySelectorAll<HTMLDetailsElement>('details[data-autoclose][open]').forEach((d) => {
        if (!d.contains(target)) d.open = false;
      });
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const open = document.querySelectorAll<HTMLDetailsElement>('details[data-autoclose][open]');
      open.forEach((d) => (d.open = false));
      // Trả focus về nút mở menu để người dùng bàn phím không bị lạc
      open[0]?.querySelector('summary')?.focus();
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);
  return null;
}
