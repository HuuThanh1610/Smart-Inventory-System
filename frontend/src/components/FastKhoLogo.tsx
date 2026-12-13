type FastKhoLogoProps = {
  compact?: boolean;
  inverted?: boolean;
  className?: string;
};

export function FastKhoLogo({ compact = false, inverted = false, className }: FastKhoLogoProps) {
  const ink = inverted ? "#F8FAFC" : "#0F172A";
  const muted = inverted ? "rgba(248,250,252,0.72)" : "#64748B";

  return (
    <span className={`inline-flex items-center gap-2.5 ${className ?? ""}`}>
      <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill={inverted ? "rgba(255,255,255,0.12)" : "#EFF6FF"} />
        <path
          d="M8.5 14.2 16 10.4l7.5 3.8v7.4L16 25.4l-7.5-3.8v-7.4Z"
          stroke="#2563EB"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path d="M16 10.4v15" stroke="#2563EB" strokeWidth="1.7" />
        <path d="M8.5 14.2 16 18l7.5-3.8" stroke="#2563EB" strokeWidth="1.7" strokeLinejoin="round" />
        <path
          d="M21.2 8.2h5.2l-1.6 1.7 1.6 1.7h-5.2"
          stroke="#1D4ED8"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {compact ? (
        <span className="sr-only">FastKho</span>
      ) : (
        <span className="leading-tight">
          <span className="block text-[15px] font-semibold tracking-tight" style={{ color: ink }}>
            FastKho
          </span>
          <span className="block text-[11px] font-medium" style={{ color: muted }}>
            Smart Inventory
          </span>
        </span>
      )}
    </span>
  );
}
