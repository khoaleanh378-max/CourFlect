'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { directionFor } from '@/lib/transition';

// Keyed by the path, so every change of page (even between two lecturers, which Next treats as the
// same section) replays the entrance and tells MirrorEffects that the new page has arrived.
export default function Template({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const previous = useRef(pathname);

  // Before the first paint of the new page: pick the turning direction (this also covers the browser's
  // back/forward buttons, which don't go through our click handler) and reset the exit pivot.
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (previous.current !== pathname) {
      root.dataset.dir = directionFor(previous.current, pathname);
      previous.current = pathname;
    }
    root.style.removeProperty('--vy');
  }, [pathname]);

  useEffect(() => {
    window.dispatchEvent(new Event('courflect:page-enter'));
  }, [pathname]);

  return (
    <div key={pathname} className="page-enter">
      {children}
    </div>
  );
}
