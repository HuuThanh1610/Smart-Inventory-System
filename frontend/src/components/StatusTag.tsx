const TONE = {
  slate: { bg: "#F1F5F9", fg: "#334155", dot: "#64748B" },
  blue: { bg: "#EFF6FF", fg: "#1D4ED8", dot: "#2563EB" },
  sky: { bg: "#E0F2FE", fg: "#0369A1", dot: "#0EA5E9" },
  indigo: { bg: "#EEF2FF", fg: "#3730A3", dot: "#4F46E5" },
  violet: { bg: "#F5F3FF", fg: "#6D28D9", dot: "#8B5CF6" },
  amber: { bg: "#FFFBEB", fg: "#B45309", dot: "#F59E0B" },
  orange: { bg: "#FFF7ED", fg: "#C2410C", dot: "#F97316" },
  green: { bg: "#ECFDF5", fg: "#047857", dot: "#10B981" },
  red: { bg: "#FEF2F2", fg: "#B91C1C", dot: "#EF4444" },
} as const;

type Tone = keyof typeof TONE;

const STATUS_TONE: Record<string, Tone> = {
  DRAFT: "slate",
  OPEN: "amber",
  CONFIRMED: "blue",
  ALLOCATED: "blue",
  PARTIALLY_RECEIVED: "amber",
  RECEIVED: "green",
  PENDING: "amber",
  IN_PROGRESS: "blue",
  PICKING: "amber",
  PICKED: "sky",
  PACKED: "violet",
  SHIPPED: "green",
  COMPLETED: "green",
  APPROVED: "green",
  IN_TRANSIT: "orange",
  PENDING_APPROVAL: "orange",
  REJECTED: "red",
  CANCELLED: "red",
  ACTIVE: "green",
  INACTIVE: "slate",
  AVAILABLE: "green",
  FULL: "amber",
  LOCKED: "red",
  MANUAL: "slate",
  SHOPEE: "orange",
  TIKTOK: "slate",
  LAZADA: "indigo",
  FACEBOOK: "blue",
  INBOUND_RECEIVE: "green",
  PUTAWAY: "blue",
  TRANSFER: "violet",
  PICK: "amber",
  SHIP: "orange",
  RETURN: "sky",
  ADJUSTMENT: "red",
  CLOSED: "green",
  HALF_OPEN: "amber",
  CB_OPEN: "red",
  PROCESSING: "blue",
  PUBLISHED: "green",
  DEAD: "red",
};

const CHANNEL_OVERRIDE: Record<string, { bg: string; fg: string; dot: string }> = {
  SHOPEE: { bg: "#FFF1EE", fg: "#C2410C", dot: "#EE4D2D" },
  TIKTOK: { bg: "#F1F5F9", fg: "#111827", dot: "#111827" },
  LAZADA: { bg: "#EEF0FF", fg: "#0F146D", dot: "#0F146D" },
  FACEBOOK: { bg: "#E8F1FE", fg: "#0B5ED7", dot: "#1877F2" },
  MANUAL: { bg: "#F1F5F9", fg: "#475569", dot: "#64748B" },
};

type StatusTagProps = {
  status: string;
  label?: string;
};

export function StatusTag({ status, label }: StatusTagProps) {
  const override = CHANNEL_OVERRIDE[status];
  const tone = TONE[STATUS_TONE[status] ?? "slate"];
  const colors = override ?? tone;

  return (
    <span
      className="status-tag"
      style={{
        background: colors.bg,
        color: colors.fg,
      }}
    >
      <span className="status-tag__dot" style={{ background: colors.dot }} />
      {label ?? status}
    </span>
  );
}
