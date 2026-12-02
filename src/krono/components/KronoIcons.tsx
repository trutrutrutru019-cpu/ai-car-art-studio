// @ts-nocheck
export function AffiliateSolidIcon({
  className = 'h-3.5 w-3.5',
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      {/* Connector spokes */}
      <path
        d="M6.2 6.2L17.8 17.8M17.8 6.2L6.2 17.8"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* 4 outer nodes */}
      <circle cx="5.2" cy="5.2" r="2.7" />
      <circle cx="18.8" cy="5.2" r="2.7" />
      <circle cx="5.2" cy="18.8" r="2.7" />
      <circle cx="18.8" cy="18.8" r="2.7" />
      {/* Center coin with $ cutout */}
      <circle cx="12" cy="12" r="5.3" />
      <text
        x="12"
        y="14.5"
        textAnchor="middle"
        fontSize="7.4"
        fontWeight="800"
        fontFamily="system-ui, sans-serif"
        fill="var(--k-surface, #1C2025)"
      >
        $
      </text>
    </svg>
  );
}
