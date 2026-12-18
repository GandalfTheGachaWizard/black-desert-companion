export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F2D18C" /><stop offset="1" stopColor="#A8742C" /></linearGradient>
      </defs>
      <path d="M12 1.5 22.5 12 12 22.5 1.5 12Z" fill="none" stroke="url(#lg)" strokeWidth="1.4" />
      <path d="M12 5.5 18.5 12 12 18.5 5.5 12Z" fill="url(#lg)" opacity="0.9" />
    </svg>
  );
}
