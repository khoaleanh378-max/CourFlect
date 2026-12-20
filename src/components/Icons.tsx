type P = { className?: string };
const base = { viewBox: '0 0 24 24', 'aria-hidden': true, focusable: false } as const;

export const SearchIcon = ({ className }: P) => (
  <svg {...base} className={className} width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
    <circle cx="10" cy="10" r="6.5" /><path d="M15 15l6 6" />
  </svg>
);
export const FilterIcon = ({ className }: P) => (
  <svg {...base} className={className} width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
    <path d="M3 4h18l-7 8.5V20l-4-2v-5.5z" />
  </svg>
);
export const CaretIcon = ({ className }: P) => (
  <svg {...base} className={className} width="14" height="14"><path d="M4 8h16l-8 9z" fill="currentColor" /></svg>
);
export const TriangleIcon = ({ className }: P) => (
  <svg {...base} className={className} width="14" height="14"><path d="M7 4l12 8-12 8z" fill="currentColor" /></svg>
);
export const ChatIcon = ({ className }: P) => (
  <svg {...base} className={className} width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round">
    <path d="M4 4h16a1 1 0 011 1v11a1 1 0 01-1 1h-8l-5 4v-4H4a1 1 0 01-1-1V5a1 1 0 011-1z" />
  </svg>
);
export const StarIcon = ({ className }: P) => (
  <svg {...base} className={className} width="24" height="24">
    <path d="M12 1.5l3.1 6.9 7.4.8-5.5 5 1.6 7.4L12 17.9 5.4 21.6 7 14.2l-5.5-5 7.4-.8z" fill="var(--star)" />
  </svg>
);
export const ArrowRightIcon = ({ className }: P) => (
  <svg {...base} className={className} width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 12h16M14 6l6 6-6 6" />
  </svg>
);
export const ArrowUpIcon = ({ className }: P) => (
  <svg {...base} className={className} width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 20V5M5 11l7-7 7 7" />
  </svg>
);
export const SunIcon = ({ className }: P) => (
  <svg {...base} className={className} width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);
export const MoonIcon = ({ className }: P) => (
  <svg {...base} className={className} width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
    <path d="M20 14.5A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.5z" />
  </svg>
);
export const ArrowLeftIcon = ({ className }: P) => (
  <svg {...base} className={className} width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 12H4M10 6l-6 6 6 6" />
  </svg>
);
export const CheckIcon = ({ className }: P) => (
  <svg {...base} className={className} width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 13l5 5L20 6" />
  </svg>
);
export const ThumbUpIcon = ({ className }: P) => (
  <svg {...base} className={className} width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
    <path d="M7 11v9H4v-9zM7 11l4-8a2 2 0 012 2v4h6a2 2 0 012 2.3l-1.3 7A2 2 0 0117.7 20H7" />
  </svg>
);
export const ThumbDownIcon = ({ className }: P) => (
  <svg {...base} className={className} width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
    <path d="M17 13V4h3v9zM17 13l-4 8a2 2 0 01-2-2v-4H5a2 2 0 01-2-2.3l1.3-7A2 2 0 016.3 4H17" />
  </svg>
);
export const ChevronIcon = ({ className }: P) => (
  <svg {...base} className={className} width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 5l7 7-7 7" />
  </svg>
);
