import Link from "next/link";

export function BowlMark({ size = 36 }: { size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-2xl bg-brand-600 text-cream-50 shadow-cta"
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 32 32"
        width={size * 0.62}
        height={size * 0.62}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
      >
        <path d="M5 15h22c0 6.1-4.9 10-11 10S5 21.1 5 15Z" fill="currentColor" fillOpacity={0.18} />
        <path d="M5 15h22c0 6.1-4.9 10-11 10S5 21.1 5 15Z" />
        <path d="M4 28h24" />
        <path d="M12 10c0-2 1.5-2 1.5-4M19 10c0-2 1.5-2 1.5-4" />
      </svg>
    </span>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="MESS MATE home">
      <BowlMark size={compact ? 32 : 38} />
      <span className="leading-none">
        <span className="block font-display text-lg font-extrabold tracking-tight text-cocoa-900">
          MESS <span className="text-brand-600">MATE</span>
        </span>
        {!compact && (
          <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-[0.18em] text-cocoa-400">
            hostel mess companion
          </span>
        )}
      </span>
    </Link>
  );
}
