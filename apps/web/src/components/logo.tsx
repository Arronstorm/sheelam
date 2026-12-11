/**
 * The Sheelam mark: a flame (your streak) with a check cut into it (done today).
 * Keep in sync with src/app/icon.svg and LOGO_SVG below, used for the app icons.
 */
export const FLAME_PATH = "M32 7c1.6 9.4 13 14.6 13 29.2C45 46.6 39.2 55 32 55S19 46.6 19 37c0-7.4 4.2-11.6 6.6-15.6 1 4.6 3 7 5.6 7.6C30 21.4 29.6 14 32 7Z";
export const CHECK_PATH = "M25.5 40.5l4.8 4.8 9.2-9.6";

/** Standalone SVG (tile + mark), for favicons and generated PNG icons. */
export const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fb923c"/><stop offset=".55" stop-color="#f97316"/><stop offset="1" stop-color="#e11d48"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#g)"/><path d="${FLAME_PATH}" fill="#fff"/><path d="${CHECK_PATH}" fill="none" stroke="#f97316" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export function LogoMark({ size = 32, animated = false, className = "" }: { size?: number; animated?: boolean; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="sheelam-tile" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fb923c" />
          <stop offset=".55" stopColor="#f97316" />
          <stop offset="1" stopColor="#e11d48" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#sheelam-tile)" />
      <g className={animated ? "flame-flicker" : undefined}>
        <path d={FLAME_PATH} fill="#fff" />
        <path d={CHECK_PATH} fill="none" stroke="#f97316" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export function Logo({ animated = false }: { animated?: boolean }) {
  return (
    <span className="flex items-center gap-2 text-lg font-bold tracking-tight">
      <LogoMark size={32} animated={animated} className="rounded-xl shadow-sm shadow-orange-500/30" />
      Sheelam
    </span>
  );
}
