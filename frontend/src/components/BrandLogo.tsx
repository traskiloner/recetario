interface BrandLogoProps {
  compact?: boolean;
  siteTitle?: string;
}

export function BrandLogo({ compact = false, siteTitle = 'recetario' }: BrandLogoProps) {
  const cleanTitle = siteTitle.replace(/\.+$/, '');

  return (
    <div className="inline-flex items-center gap-3 select-none">
      {/* Concepto B: Olive Green Badge + Recipe Card + Terracotta Bookmark + Minimalist Chef Hat */}
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 112 112"
        className="w-10 h-10 md:w-11 md:h-11 shrink-0 drop-shadow-xs"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="brandGradConceptB" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#365B45" />
            <stop offset="100%" stopColor="#223D2D" />
          </linearGradient>
        </defs>
        <rect width="112" height="112" rx="26" fill="url(#brandGradConceptB)" />

        {/* Recipe Card Frame */}
        <rect x="26" y="20" width="60" height="72" rx="10" fill="#FAF7F0" />

        {/* Terracotta Bookmark Ribbon */}
        <path d="M66 20 H78 V46 L72 41 L66 46 Z" fill="#E06D44" />

        {/* Minimalist Chef Hat inside card */}
        <path
          d="M41 56 C36 56, 34 49, 39 46 C38 40, 46 37, 51 41 C56 37, 64 40, 63 46 C68 49, 66 56, 61 56 Z"
          fill="none"
          stroke="#2B4C39"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        <path
          d="M41 56 V63 H61 V56"
          fill="none"
          stroke="#2B4C39"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Recipe Lines inside card */}
        <line
          x1="37"
          y1="73"
          x2="66"
          y2="73"
          stroke="#E06D44"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <line
          x1="37"
          y1="81"
          x2="75"
          y2="81"
          stroke="#A3B5A8"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>

      {/* Concepto B Wordmark */}
      <div className="flex flex-col leading-none">
        <div className="flex items-baseline">
          <span className="text-xl md:text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
            {cleanTitle.toLowerCase()}
          </span>
          <span className="text-xl md:text-2xl font-extrabold text-[#E06D44]">.</span>
        </div>
        {!compact && (
          <span className="text-[10px] font-semibold tracking-[0.16em] uppercase text-[var(--accent-sage)] mt-0.5">
            Traskiloner Kitchen
          </span>
        )}
      </div>
    </div>
  );
}
