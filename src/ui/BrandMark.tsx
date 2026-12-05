export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="6" fill="var(--accent)" />
      <path
        d="M7 26 L16 14 L25 26"
        fill="none"
        stroke="var(--bg)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* The star over the peak, as in favicon.svg and the app icon. */}
      <path d="M16 2.8 L17.2 6.8 L21.2 8 L17.2 9.2 L16 13.2 L14.8 9.2 L10.8 8 L14.8 6.8 Z" fill="var(--bg)" transform="translate(0 -0.8) scale(1 0.92)" />
    </svg>
  );
}
