import { AlertOutlined, ReloadOutlined, ThunderboltOutlined } from "@ant-design/icons";
import {
  Button,
  InputNumber,
  Modal,
  Slider,
  Switch,
  Table,
  Tabs,
  message,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import {
  getResilienceStatus,
  listOutboxEvents,
  processOutboxNow,
  replayAllDeadOutbox,
  replayOutboxEvent,
  resetCircuitBreaker,
  updateFaultInjection,
} from "../../api/resilience";
import { extractError } from "../../api/http";
import { AppCard } from "../../components/AppCard";
import { EmptyState } from "../../components/EmptyState";
import { PageHeader } from "../../components/PageHeader";
import { StatusTag } from "../../components/StatusTag";
import { useAuthStore } from "../../store/auth-store";
import type {
  CircuitBreakerStatus,
  FaultInjectionConfig,
  OutboxEvent,
  OutboxStatus,
  ResiliencePartner,
  ResilienceStatus,
} from "../../types/api";

const partnerMeta: Record<ResiliencePartner, { title: string; hint: string }> = {
  ecommerceSync: {
    title: "Ecommerce Sync",
    hint: "Đồng bộ tồn kho lên Shopee / TikTok / Lazada",
  },
  carrierWebhook: {
    title: "Carrier Webhook",
    hint: "Đẩy vận đơn sang GHN / SPX / GHTK",
  },
};

const eventLabel: Record<string, string> = {
  INVENTORY_SYNC_REQUIRED: "Đồng bộ tồn kho",
  SHIPMENT_DISPATCHED: "Xuất vận đơn",
  RETURN_COMPLETED: "Hoàn tất hoàn hàng",
};

const channelLabel: Record<string, string> = {
  ECOMMERCE_SYNC: "Ecommerce Sync",
  CARRIER_WEBHOOK: "Carrier Webhook",
};

const statusLabel: Record<OutboxStatus, string> = {
  PENDING: "Chờ xử lý",
  PROCESSING: "Đang gửi",
  PUBLISHED: "Đã gửi",
  DEAD: "DLQ",
};

function formatTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("vi-VN", { hour12: false });
}

function prettyJson(raw: string) {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function ResiliencePage() {
  const role = useAuthStore((state) => state.user?.role);
  const [status, setStatus] = useState<ResilienceStatus | null>(null);
  const [events, setEvents] = useState<OutboxEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState<OutboxStatus | "ALL">("ALL");
  const [loading, setLoading] = useState(false);
  const [savingPartner, setSavingPartner] = useState<ResiliencePartner | null>(null);
  const [draft, setDraft] = useState<Record<ResiliencePartner, FaultInjectionConfig>>({
    ecommerceSync: { enabled: false, failureRate: 0, delayMs: 0 },
    carrierWebhook: { enabled: false, failureRate: 0, delayMs: 0 },
  });
  const [payload, setPayload] = useState<OutboxEvent | null>(null);

  const counts = status?.outboxCounts ?? {};
  const deadCount = counts.DEAD ?? 0;

  async function loadStatus() {
    const next = await getResilienceStatus();
    setStatus(next);
    setDraft({
      ecommerceSync: next.faultInjection.ecommerceSync ?? { enabled: false, failureRate: 0, delayMs: 0 },
      carrierWebhook: next.faultInjection.carrierWebhook ?? { enabled: false, failureRate: 0, delayMs: 0 },
    });
    return next;
  }

  async function loadEvents(nextPage = page, nextTab = tab) {
    const data = await listOutboxEvents({
      status: nextTab === "ALL" ? undefined : nextTab,
      page: nextPage - 1,
      size: 10,
    });
    setEvents(data.items);
    setTotal(data.totalElements);
  }

  async function refresh(nextPage = page, nextTab = tab) {
    setLoading(true);
    try {
      await Promise.all([loadStatus(), loadEvents(nextPage, nextTab)]);
    } catch (error) {
      message.error(extractError(error, "Không tải được trạng thái resilience"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (role !== "SUPER_ADMIN") return;
    void refresh(1, "ALL");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  const breakers = useMemo(() => {
    const byName = new Map((status?.circuitBreakers ?? []).map((item) => [item.name, item]));
    return (Object.keys(partnerMeta) as ResiliencePartner[]).map((name) => ({
      name,
      breaker: byName.get(name),
    }));
  }, [status]);

  if (role !== "SUPER_ADMIN") {
    return <Navigate to="/" replace />;
  }

  async function savePartner(partner: ResiliencePartner) {
    setSavingPartner(partner);
    try {
      const config = draft[partner];
      await updateFaultInjection({
        partner,
        enabled: config.enabled,
        failureRate: config.failureRate,
        delayMs: config.delayMs,
      });
      message.success("Đã lưu cấu hình giả lập lỗi");
      await refresh();
    } catch (error) {
      message.error(extractError(error, "Không lưu được cấu hình giả lập lỗi"));
    } finally {
      setSavingPartner(null);
    }
  }

  async function runWorker() {
    setLoading(true);
    try {
      const result = await processOutboxNow();
      message.success(`Worker xong: gửi ${result.published}, retry ${result.retried}, DLQ ${result.dead}`);
      await refresh();
    } catch (error) {
      message.error(extractError(error, "Không chạy được worker"));
      setLoading(false);
    }
  }

  async function replayDead() {
    setLoading(true);
    try {
      const result = await replayAllDeadOutbox();
      message.success(`Đã replay DLQ: gửi ${result.published}, retry ${result.retried}`);
      await refresh();
    } catch (error) {
      message.error(extractError(error, "Không replay được DLQ"));
      setLoading(false);
    }
  }

  return (
    <section className="resilience-page">
      <PageHeader
        title="Giám sát hệ thống"
        description="Circuit breaker, giả lập lỗi đối tác và hàng đợi Outbox / DLQ. API nghiệp vụ vẫn trả 200 khi đối tác ngoài lỗi."
        extra={
          <Button icon={<ReloadOutlined />} onClick={() => void refresh()} loading={loading}>
            Làm mới
          </Button>
        }
      />

      <div className="breaker-grid">
        {breakers.map(({ name, breaker }) => (
          <BreakerCard
            key={name}
            name={name}
            breaker={breaker}
            onReset={async () => {
              try {
                await resetCircuitBreaker(name);
                message.success(`Đã reset ${partnerMeta[name].title}`);
                await refresh();
              } catch (error) {
                message.error(extractError(error, "Không reset được circuit breaker"));
              }
            }}
          />
        ))}
      </div>

      <AppCard className="mt-5">
        <div className="section-head">
          <div>
            <h2 className="section-head__title">Giả lập lỗi đối tác</h2>
            <p className="section-head__desc">
              Bật lỗi 100% → Xuất hàng / Nhập hàng → Circuit breaker mở và event vào DLQ → Tắt lỗi → Replay DLQ.
            </p>
          </div>
          <Button type="primary" icon={<ThunderboltOutlined />} onClick={() => void runWorker()} loading={loading}>
            Chạy Worker ngay
          </Button>
        </div>
        <div className="fault-grid">
          {(Object.keys(partnerMeta) as ResiliencePartner[]).map((partner) => (
            <FaultPanel
              key={partner}
              partner={partner}
              config={draft[partner]}
              saving={savingPartner === partner}
              onChange={(next) => setDraft((current) => ({ ...current, [partner]: next }))}
              onSave={() => void savePartner(partner)}
            />
          ))}
        </div>
      </AppCard>

      <AppCard className="mt-5" padding="none">
        <div className="outbox-toolbar">
          <div>
            <h2 className="section-head__title">Outbox & Dead Letter Queue</h2>
            <p className="section-head__desc">Event ghi cùng transaction nghiệp vụ, worker gửi lại bằng SKIP LOCKED.</p>
          </div>
          {deadCount > 0 ? (
            <Button danger onClick={() => void replayDead()} loading={loading}>
              Replay tất cả DLQ ({deadCount})
            </Button>
          ) : null}
        </div>
        <Tabs
          activeKey={tab}
          onChange={(key) => {
            const next = key as OutboxStatus | "ALL";
            setTab(next);
            setPage(1);
            void refresh(1, next);
          }}
          items={[
            { key: "ALL", label: `Tất cả (${sumCounts(counts)})` },
            { key: "PENDING", label: `Chờ xử lý (${counts.PENDING ?? 0})` },
            { key: "PUBLISHED", label: `Đã gửi (${counts.PUBLISHED ?? 0})` },
            { key: "DEAD", label: `Lỗi / DLQ (${deadCount})` },
          ]}
        />
        <Table
          rowKey="id"
          loading={loading}
          dataSource={events}
          pagination={{
            current: page,
            pageSize: 10,
            total,
            onChange: (nextPage) => {
              setPage(nextPage);
              void refresh(nextPage, tab);
            },
          }}
          locale={{
            emptyText: (
              <EmptyState
                title="Chưa có outbox event"
                description="Xuất hàng hoặc hoàn tất put-away / kiểm kê / QC hoàn để sinh event."
              />
            ),
          }}
          columns={[
            {
              title: "Thời gian",
              dataIndex: "createdAt",
              width: 170,
              render: (value: string) => <span className="tabular">{formatTime(value)}</span>,
            },
            {
              title: "Loại event",
              dataIndex: "eventType",
              render: (value: string) => eventLabel[value] ?? value,
            },
            {
              title: "Kênh đích",
              dataIndex: "targetChannel",
              render: (value: string) => channelLabel[value] ?? value,
            },
            {
              title: "Correlation ID",
              dataIndex: "correlationId",
              render: (value?: string) => <span className="font-mono text-xs">{value || "—"}</span>,
            },
            {
              title: "Số lần thử",
              render: (_, record) => (
                <span className="tabular">
                  {record.retryCount}/{record.maxRetries}
                </span>
              ),
            },
            {
              title: "Trạng thái",
              dataIndex: "status",
              render: (value: OutboxStatus) => <StatusTag status={value} label={statusLabel[value] ?? value} />,
            },
            {
              title: "Lỗi gần nhất",
              dataIndex: "lastError",
              ellipsis: true,
              render: (value?: string) => value || "—",
            },
            {
              title: "",
              width: 180,
              render: (_, record) => (
                <div className="flex flex-wrap gap-2">
                  <Button size="small" onClick={() => setPayload(record)}>
                    Xem payload
                  </Button>
                  {record.status === "DEAD" ? (
                    <Button
                      size="small"
                      onClick={async () => {
                        try {
                          await replayOutboxEvent(record.id);
                          message.success("Đã đưa event về PENDING");
                          await refresh();
                        } catch (error) {
                          message.error(extractError(error, "Không replay được event"));
                        }
                      }}
                    >
                      Replay
                    </Button>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      </AppCard>

      <Modal
        title="Payload event"
        open={payload != null}
        onCancel={() => setPayload(null)}
        footer={null}
        width={640}
      >
        {payload ? (
          <pre className="payload-view">{prettyJson(payload.payload)}</pre>
        ) : null}
      </Modal>
    </section>
  );
}

function sumCounts(counts: Record<string, number>) {
  return Object.values(counts).reduce((sum, value) => sum + (value ?? 0), 0);
}

function BreakerCard({
  name,
  breaker,
  onReset,
}: {
  name: ResiliencePartner;
  breaker?: CircuitBreakerStatus;
  onReset: () => void;
}) {
  const state = breaker?.state ?? "CLOSED";
  const failureRate = breaker?.failureRate ?? -1;
  return (
    <article className={`breaker-card breaker-card--${state.toLowerCase()}`}>
      <div className="breaker-card__top">
        <div>
          <p className="breaker-card__kicker">{partnerMeta[name].hint}</p>
          <h3 className="breaker-card__title">{partnerMeta[name].title}</h3>
        </div>
        <StatusTag status={state === "OPEN" ? "CB_OPEN" : state} label={state} />
      </div>
      <dl className="breaker-stats">
        <div>
          <dt>Tỷ lệ lỗi</dt>
          <dd className="tabular">{failureRate < 0 ? "—" : `${failureRate.toFixed(0)}%`}</dd>
        </div>
        <div>
          <dt>Buffered</dt>
          <dd className="tabular">{breaker?.bufferedCalls ?? 0}</dd>
        </div>
        <div>
          <dt>Failed</dt>
          <dd className="tabular">{breaker?.failedCalls ?? 0}</dd>
        </div>
      </dl>
      <Button onClick={onReset}>Reset</Button>
    </article>
  );
}

function FaultPanel({
  partner,
  config,
  saving,
  onChange,
  onSave,
}: {
  partner: ResiliencePartner;
  config: FaultInjectionConfig;
  saving: boolean;
  onChange: (next: FaultInjectionConfig) => void;
  onSave: () => void;
}) {
  return (
    <div className="fault-panel">
      <div className="fault-panel__head">
        <div>
          <p className="fault-panel__title">{partnerMeta[partner].title}</p>
          <p className="fault-panel__hint">{partnerMeta[partner].hint}</p>
        </div>
        <Switch
          checked={config.enabled}
          onChange={(enabled) => onChange({ ...config, enabled })}
          checkedChildren="Bật"
          unCheckedChildren="Tắt"
        />
      </div>
      <label className="fault-field">
        <span>Tỷ lệ lỗi ({config.failureRate}%)</span>
        <Slider
          min={0}
          max={100}
          value={config.failureRate}
          onChange={(failureRate) => onChange({ ...config, failureRate })}
        />
      </label>
      <label className="fault-field">
        <span>Độ trễ (ms)</span>
        <InputNumber
          min={0}
          max={5000}
          step={100}
          value={config.delayMs}
          onChange={(delayMs) => onChange({ ...config, delayMs: delayMs ?? 0 })}
          style={{ width: "100%" }}
        />
      </label>
      <Button type="primary" icon={<AlertOutlined />} loading={saving} onClick={onSave}>
        Lưu cấu hình
      </Button>
    </div>
  );
}
