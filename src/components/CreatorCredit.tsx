export function CreatorCredit({ className = '' }: { className?: string }) {
  return (
    <div
      className={`flex flex-wrap items-center justify-center gap-1.5 text-xs text-[#8D99AE] ${className}`}
    >
      <span>Designed and managed by</span>
      <a
        href="https://www.instagram.com/malayalimaverick/"
        target="_blank"
        rel="noopener noreferrer"
        data-focusable="true"
        className="inline-flex items-center gap-1.5 font-semibold text-white/90 hover:text-white transition-colors rounded-md px-1 py-0.5"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="h-4 w-4 shrink-0 rounded-[4px]"
        >
          <defs>
            <linearGradient id="ig-brand-grad" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FD5949" />
              <stop offset="45%" stopColor="#D6249F" />
              <stop offset="100%" stopColor="#285AEB" />
            </linearGradient>
          </defs>
          <rect width="24" height="24" rx="6" fill="url(#ig-brand-grad)" />
          <rect
            x="5.5"
            y="5.5"
            width="13"
            height="13"
            rx="4"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.9"
          />
          <circle
            cx="12"
            cy="12"
            r="3.1"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.9"
          />
          <circle cx="16.1" cy="7.9" r="1.05" fill="#FFFFFF" />
        </svg>
        <span>Malayalimaverick</span>
      </a>
    </div>
  );
}
