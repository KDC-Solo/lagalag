export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="6" fill="var(--accent)" />
      <path
        d="M5.5 25.5 L14 12 L22.5 25.5"
        fill="none"
        stroke="var(--bg)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* The moon beside the peak, as in favicon.svg and the app icon. */}
      <circle cx="23.5" cy="8.5" r="3.6" fill="var(--bg)" />
    </svg>
  );
}
