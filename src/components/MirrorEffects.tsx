'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { directionFor } from '@/lib/transition';

const LEAVE_MS = 270; // matches the exit transition in globals.css
const GLINT = '.lcard, .scard, .start, .pill-btn, .l-photo-box';

export default function MirrorEffects() {
  const router = useRouter();
  const sweep = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

    function runSweep() {
      const el = sweep.current;
      if (!el) return;
      el.classList.remove('run');
      void el.offsetWidth; // restart the animation
      el.classList.add('run');
    }

    // Capture phase, so we run before Next's <Link> handler. Link ignores clicks that are already handled.
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (reduce.matches || !(e.target instanceof Element)) return;
      const a = e.target.closest('a[href]') as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname) return; // same page: #anchors, filters and pagination navigate normally

      e.preventDefault();
      root.dataset.dir = directionFor(window.location.pathname, url.pathname);
      root.style.setProperty('--vy', `${window.scrollY + window.innerHeight / 2}px`); // pivot around what you're looking at
      root.dataset.leaving = 'true';
      runSweep();
      window.setTimeout(() => router.push(url.pathname + url.search + url.hash), LEAVE_MS);
      window.setTimeout(() => delete root.dataset.leaving, 4000); // safety net if navigation never happens
    }

    // Sent by app/template.tsx each time a new page mounts (including first load and back/forward).
    function onPageEnter() {
      if (root.dataset.leaving === 'true') delete root.dataset.leaving; // sweep already running from the click
      else if (!reduce.matches) runSweep();
    }

    let raf = 0;
    function onMove(e: PointerEvent) {
      if (e.pointerType === 'touch' || !(e.target instanceof Element)) return;
      const el = e.target.closest(GLINT) as HTMLElement | null;
      if (!el) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        const px = x / r.width - 0.5; // -0.5 (left) .. 0.5 (right)
        const py = y / r.height - 0.5;
        const max = el.matches('.l-photo-box') ? 9 : el.matches('.start, .pill-btn') ? 5 : 8; // degrees of tilt
        el.style.setProperty('--mx', `${x}px`);
        el.style.setProperty('--my', `${y}px`);
        el.style.setProperty('--ry', `${px * 2 * max}deg`);
        el.style.setProperty('--rx', `${-py * 2 * max}deg`);
        el.style.setProperty('--sx', `${-px * 20}px`);       // the shadow slides opposite to the tilt
        el.style.setProperty('--sy', `${py * 20 + 16}px`);
      });
    }

    document.addEventListener('click', onClick, true);
    document.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('courflect:page-enter', onPageEnter);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('pointermove', onMove);
      window.removeEventListener('courflect:page-enter', onPageEnter);
      cancelAnimationFrame(raf);
    };
  }, [router]);

  return <div ref={sweep} className="mirror-sweep" aria-hidden="true" />;
}
