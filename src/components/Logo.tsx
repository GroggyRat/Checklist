export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" className="fill-navy" />
      <path d="M17 33l10 10 20-22" fill="none" className="stroke-brand" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
