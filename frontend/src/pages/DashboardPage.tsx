import {
  AlertOutlined,
  AppstoreOutlined,
  ImportOutlined,
  InboxOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import { Button, Progress, Segmented, Skeleton, Tabs, message } from "antd";
import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { downloadReport, getDashboardOverview } from "../api/dashboard";
import { extractError } from "../api/http";
import { AppCard } from "../components/AppCard";
import { EmptyState } from "../components/EmptyState";
import { useAuthStore } from "../store/auth-store";
import { channelColors } from "../theme/themeConfig";
import type { DashboardOverview, SalesChannel } from "../types/api";

const channelLabel: Record<SalesChannel, string> = {
  MANUAL: "Manual",
  SHOPEE: "Shopee",
  TIKTOK: "TikTok",
  LAZADA: "Lazada",
  FACEBOOK: "Facebook",
};

function fmt(value?: number) {
  if (value == null) return "0";
  return Number(value).toLocaleString("vi-VN");
}

function formatDateLabel(value: string) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
}

type KpiCardProps = {
  label: string;
  value: string;
  hint: string;
  icon: ReactNode;
  tone?: "blue" | "green" | "amber" | "red";
  onClick?: () => void;
};

const badgeTone: Record<NonNullable<KpiCardProps["tone"]>, { bg: string; color: string }> = {
  blue: { bg: "#EFF6FF", color: "#2563EB" },
  green: { bg: "#ECFDF5", color: "#047857" },
  amber: { bg: "#FFFBEB", color: "#B45309" },
  red: { bg: "#FEF2F2", color: "#B91C1C" },
};

function KpiCard({ label, value, hint, icon, tone = "blue", onClick }: KpiCardProps) {
  const colors = badgeTone[tone];
  const className = [
    "kpi-card",
    onClick && tone === "amber" ? "kpi-card--alert" : "",
    onClick && tone === "red" ? "kpi-card--danger" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const body = (
    <>
      <div className="kpi-card__top">
        <p className="kpi-card__label">{label}</p>
        <span className="kpi-card__badge" style={{ background: colors.bg, color: colors.color }}>
          {icon}
        </span>
      </div>
      <p className="kpi-card__value">{value}</p>
      <p className="kpi-card__hint">{hint}</p>
    </>
  );

  if (onClick) {
    return (
      <button type="button" className={className} onClick={onClick}>
        {body}
      </button>
    );
  }
  return <div className={className}>{body}</div>;
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ dataKey?: string; value?: number; color?: string; name?: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <p className="m-0 mb-2 text-xs font-semibold text-[var(--muted)]">{label}</p>
      {payload.map((item) => (
        <p key={String(item.dataKey)} className="m-0 flex items-center justify-between gap-6 text-sm">
          <span className="flex items-center gap-2 text-[var(--body)]">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: item.color }} />
            {item.name}
          </span>
          <span className="tabular font-semibold text-[var(--ink)]">{fmt(item.value)}</span>
        </p>
      ))}
    </div>
  );
}

export function DashboardPage() {
  const warehouseId = useAuthStore((state) => state.selectedWarehouseId);
  const user = useAuthStore((state) => state.user);
  const warehouse = user?.warehouses.find((item) => item.id === warehouseId);
  const navigate = useNavigate();
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<DashboardOverview | null>(null);

  async function load(nextDays = days) {
    if (!warehouseId) return;
    setLoading(true);
    try {
      setData(await getDashboardOverview(nextDays, nextDays));
    } catch (error) {
      message.error(extractError(error, "Không tải được dashboard"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(days);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseId]);

  const pending = data?.pendingTasks;
  const alertCount = (data?.lowStockCount ?? 0) + (data?.expiringBatchCount ?? 0);
  const utilization = Number(data?.warehouseUtilizationPercent ?? 0);
  const trend = (data?.inboundOutboundTrend ?? []).map((item) => ({
    ...item,
    label: formatDateLabel(item.date),
  }));
  const channelChart = (data?.ordersByChannel ?? []).map((item) => ({
    name: channelLabel[item.channel],
    channel: item.channel,
    value: item.orderCount,
    color: channelColors[item.channel],
  }));
  const channelTotal = channelChart.reduce((sum, item) => sum + item.value, 0);
  const maxShipped = Math.max(1, ...(data?.topMovingSkus ?? []).map((item) => item.shippedQty));
  const maxDead = Math.max(1, ...(data?.deadStock ?? []).map((item) => item.totalOnHand));

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Chào buổi sáng" : hour < 18 ? "Chào buổi chiều" : "Chào buổi tối";

  const queue = useMemo(
    () => [
      { key: "putaway", label: "Put-away chờ xử lý", count: pending?.putawayPending ?? 0, color: "#F59E0B", to: "/inbound/putaway" },
      { key: "pick", label: "Lấy hàng đang chờ", count: pending?.pickPending ?? 0, color: "#2563EB", to: "/outbound/picking" },
      { key: "pack", label: "Đang đóng gói", count: pending?.packInProgress ?? 0, color: "#8B5CF6", to: "/outbound/packing" },
      { key: "return", label: "Hàng hoàn chờ QC", count: pending?.returnPending ?? 0, color: "#EF4444", to: "/returns" },
      { key: "count", label: "Kiểm kê chờ duyệt", count: pending?.cycleCountPendingApproval ?? 0, color: "#F97316", to: "/cycle-counts" },
    ],
    [pending],
  );

  if (!warehouseId) {
    return (
      <EmptyState
        title="Chưa chọn kho"
        description="Chọn kho trên thanh trên cùng trước khi xem dashboard điều hành."
      />
    );
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-header__title">
            {greeting}
            {user?.fullName ? `, ${user.fullName.split(" ").slice(-1)[0]}` : ""}
          </h1>
          <p className="page-header__desc">
            {warehouse ? `${warehouse.code} · ${warehouse.name}` : "Kho đang chọn"}
            <span className="ml-2 inline-flex items-center gap-1.5 align-middle text-[12px] font-semibold text-[#047857]">
              <span className="warehouse-switcher__dot" />
              realtime
            </span>
          </p>
        </div>
        <div className="page-header__extra">
          <Segmented
            value={days}
            onChange={(value) => {
              const next = Number(value);
              setDays(next);
              void load(next);
            }}
            options={[
              { label: "7 ngày", value: 7 },
              { label: "30 ngày", value: 30 },
              { label: "90 ngày", value: 90 },
            ]}
          />
          <Button icon={<ReloadOutlined />} onClick={() => void load(days)} loading={loading}>
            Làm mới
          </Button>
          <Button onClick={() => navigate("/inbound/purchase-orders")}>+ Nhập hàng</Button>
          <Button type="primary" onClick={() => navigate("/outbound/sales-orders")}>
            + Tạo đơn xuất
          </Button>
        </div>
      </header>

      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="app-card p-5">
              <Skeleton active paragraph={{ rows: 2 }} title={false} />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Tồn khả dụng"
            value={fmt(data?.totalAvailable)}
            hint={`Trên tổng ${fmt(data?.totalSkusInStock)} SKU đang lưu kho`}
            icon={<AppstoreOutlined />}
            tone="blue"
          />
          <KpiCard
            label="Tồn on-hand"
            value={fmt(data?.totalOnHand)}
            hint={`${fmt(data?.totalAllocated)} đơn vị đang giữ cho đơn xuất`}
            icon={<InboxOutlined />}
            tone="green"
          />
          <KpiCard
            label="Cảnh báo kho"
            value={fmt(alertCount)}
            hint={`${fmt(data?.lowStockCount)} sắp hết · ${fmt(data?.expiringBatchCount)} sắp hết hạn. Bấm để xem cảnh báo`}
            icon={<AlertOutlined />}
            tone={alertCount > 0 ? "amber" : "blue"}
            onClick={() => navigate("/inventory/alerts")}
          />
          <KpiCard
            label="Việc cần xử lý"
            value={fmt(queue.reduce((sum, item) => sum + item.count, 0))}
            hint="Put-away, lấy hàng, đóng gói, hoàn và kiểm kê"
            icon={<ImportOutlined />}
            tone={queue.some((item) => item.count > 0) ? "amber" : "blue"}
          />
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,15fr)_minmax(0,9fr)]">
        <AppCard>
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="m-0 text-base font-semibold text-[var(--ink)]">Nhập vs Xuất theo ngày</h2>
              <p className="m-0 mt-1 text-sm text-[var(--muted)]">Khối lượng theo kho đang chọn</p>
            </div>
          </div>
          <div className="h-72">
            {loading && !data ? (
              <Skeleton active paragraph={{ rows: 8 }} title={false} />
            ) : trend.length === 0 ? (
              <EmptyState title="Chưa có biến động" description="Khi có phiếu nhập hoặc xuất, biểu đồ sẽ hiện tại đây." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trend} barGap={4}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#64748B" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: "#64748B" }} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: "#F8FAFC" }} />
                  <Bar dataKey="inboundQty" name="SL Nhập" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={18} />
                  <Bar dataKey="outboundQty" name="SL Xuất" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </AppCard>

        <AppCard className="flex flex-col gap-5">
          <div>
            <h2 className="m-0 text-base font-semibold text-[var(--ink)]">Tỷ lệ lấp đầy kho</h2>
            <p className="m-0 mt-1 text-sm text-[var(--muted)]">STORAGE on-hand / sức chứa kệ</p>
            <div className="mt-4 flex items-center gap-4">
              <Progress
                type="circle"
                percent={Math.round(utilization)}
                size={92}
                strokeColor={utilization >= 90 ? "#EF4444" : utilization >= 75 ? "#F59E0B" : "#2563EB"}
                strokeWidth={8}
              />
              <p className="m-0 text-sm leading-6 text-[var(--muted)]">
                {utilization >= 90
                  ? "Kho gần đầy. Ưu tiên xuất hàng tồn chết."
                  : "Còn chỗ cho nhập hàng. Theo dõi put-away để giải phóng dock."}
              </p>
            </div>
          </div>
          <div>
            <h2 className="m-0 text-base font-semibold text-[var(--ink)]">Việc cần xử lý ngay</h2>
            <div className="mt-2">
              {queue.map((item) => (
                <button key={item.key} type="button" className="action-row" onClick={() => navigate(item.to)}>
                  <span className="action-row__dot" style={{ background: item.color }} />
                  <span className="action-row__label">{item.label}</span>
                  <span className="action-row__count">{fmt(item.count)}</span>
                </button>
              ))}
            </div>
          </div>
        </AppCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <AppCard>
          <h2 className="m-0 text-base font-semibold text-[var(--ink)]">Đơn hàng theo kênh bán</h2>
          <p className="m-0 mt-1 text-sm text-[var(--muted)]">{fmt(channelTotal)} đơn trong {days} ngày gần nhất</p>
          {channelChart.length === 0 ? (
            <EmptyState title="Chưa có đơn" description="Tạo đơn xuất để xem tỷ trọng theo kênh." extra={<Button type="primary" onClick={() => navigate("/outbound/sales-orders")}>Tạo đơn xuất</Button>} />
          ) : (
            <div className="mt-4 grid items-center gap-4 sm:grid-cols-[160px_1fr]">
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={channelChart} dataKey="value" innerRadius={48} outerRadius={72} paddingAngle={2} stroke="none">
                      {channelChart.map((item) => (
                        <Cell key={item.channel} fill={item.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="m-0 space-y-2 p-0">
                {channelChart.map((item) => (
                  <li key={item.channel} className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex items-center gap-2 font-medium text-[var(--ink)]">
                      <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: item.color }} />
                      {item.name}
                    </span>
                    <span className="tabular text-[var(--muted)]">
                      {fmt(item.value)} · {channelTotal ? Math.round((item.value / channelTotal) * 100) : 0}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </AppCard>

        <AppCard>
          <Tabs
            items={[
              {
                key: "top",
                label: "Hàng bán chạy",
                children: (
                  <SkuList
                    emptyTitle="Chưa có SKU chuyển động"
                    emptyHint="Khi có đơn xuất, top moving sẽ hiện tại đây."
                    rows={(data?.topMovingSkus ?? []).map((item, index) => ({
                      id: item.productId,
                      sku: item.sku,
                      name: item.productName,
                      value: item.shippedQty,
                      ratio: item.shippedQty / maxShipped,
                      rank: index + 1,
                      suffix: "đã xuất",
                    }))}
                  />
                ),
              },
              {
                key: "dead",
                label: "Hàng tồn chết",
                children: (
                  <SkuList
                    emptyTitle="Không có tồn chết"
                    emptyHint="SKU không xuất trong kỳ lọc sẽ xuất hiện ở đây."
                    rows={(data?.deadStock ?? []).map((item, index) => ({
                      id: item.productId,
                      sku: item.sku,
                      name: item.productName,
                      value: item.totalOnHand,
                      ratio: item.totalOnHand / maxDead,
                      rank: index + 1,
                      suffix: item.lastShippedAt ? `xuất ${item.lastShippedAt.slice(0, 10)}` : "chưa xuất",
                    }))}
                  />
                ),
              },
            ]}
            tabBarExtraContent={
              <Button
                size="small"
                onClick={async () => {
                  try {
                    await downloadReport(`/reports/dead-stock/export?format=xlsx&days=${days}`, `dead-stock-${days}d.xlsx`);
                  } catch (error) {
                    message.error(extractError(error, "Không xuất được Excel"));
                  }
                }}
              >
                Xuất Excel Dead Stock
              </Button>
            }
          />
        </AppCard>
      </div>
    </section>
  );
}

function SkuList({
  rows,
  emptyTitle,
  emptyHint,
}: {
  rows: Array<{ id: string; sku: string; name: string; value: number; ratio: number; rank: number; suffix: string }>;
  emptyTitle: string;
  emptyHint: string;
}) {
  if (rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyHint} />;
  }
  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.id} className="grid grid-cols-[24px_1fr_auto] items-center gap-3">
          <span className={`rank-chip rank-chip--${Math.min(row.rank, 3)}`}>#{row.rank}</span>
          <div className="min-w-0">
            <p className="m-0 truncate text-sm font-semibold text-[var(--ink)]">
              <span className="tabular">{row.sku}</span>
              <span className="ml-2 font-medium text-[var(--muted)]">{row.name}</span>
            </p>
            <div className="mini-bar mt-1.5">
              <div className="mini-bar__fill" style={{ width: `${Math.max(8, Math.round(row.ratio * 100))}%` }} />
            </div>
          </div>
          <span className="tabular text-xs font-semibold text-[var(--muted)]">
            {fmt(row.value)} {row.suffix}
          </span>
        </div>
      ))}
    </div>
  );
}
