import { BarcodeOutlined } from "@ant-design/icons";
import { Alert, Button, Input, Progress, Select, Table, message } from "antd";
import type { InputRef } from "antd";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  completePackOrder,
  getPackOrder,
  listPackOrders,
  listSalesOrders,
  scanPackOrder,
  startPackOrder,
} from "../../api/outbound";
import { extractError } from "../../api/http";
import { AppCard } from "../../components/AppCard";
import { EmptyState } from "../../components/EmptyState";
import { FilterBar } from "../../components/FilterBar";
import { PageHeader } from "../../components/PageHeader";
import { StatusTag } from "../../components/StatusTag";
import { WarehouseEmpty } from "../../components/WarehouseEmpty";
import { useAuthStore } from "../../store/auth-store";
import type { PackOrder, PackOrderStatus, SalesOrder, SalesOrderItem } from "../../types/api";

export function PackingPage() {
  const warehouseId = useAuthStore((state) => state.selectedWarehouseId);
  const scanRef = useRef<InputRef>(null);
  const [pickedOrders, setPickedOrders] = useState<SalesOrder[]>([]);
  const [rows, setRows] = useState<PackOrder[]>([]);
  const [active, setActive] = useState<PackOrder | null>(null);
  const [scanValue, setScanValue] = useState("");
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanOk, setScanOk] = useState(false);
  const [loading, setLoading] = useState(false);

  async function loadLists() {
    if (!warehouseId) return;
    setLoading(true);
    try {
      const [picked, packing] = await Promise.all([
        listSalesOrders({ status: "PICKED", size: 50 }),
        listPackOrders({ size: 20 }),
      ]);
      setPickedOrders(picked.items);
      setRows(packing.items);
    } catch (error) {
      message.error(extractError(error, "Không tải được danh sách đóng gói"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadLists();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseId]);

  useEffect(() => {
    if (active?.status === "IN_PROGRESS") {
      scanRef.current?.focus();
    }
  }, [active]);

  const progressItems = useMemo(() => active?.items ?? [], [active]);
  const fullyPacked = Boolean(active?.fullyPacked);
  const packedQty = progressItems.reduce((sum, item) => sum + item.packedQty, 0);
  const orderedQty = progressItems.reduce((sum, item) => sum + item.orderedQty, 0);
  const overall = orderedQty === 0 ? 0 : Math.round((packedQty / orderedQty) * 100);
  const stageClass = scanError ? "scan-stage scan-stage--err" : scanOk ? "scan-stage scan-stage--ok" : "scan-stage";

  async function start(salesOrderId: string) {
    try {
      const pack = await startPackOrder(salesOrderId);
      setActive(pack);
      setScanError(null);
      setScanOk(false);
      setScanValue("");
      message.success("Đã bắt đầu đóng gói");
      void loadLists();
      requestAnimationFrame(() => scanRef.current?.focus());
    } catch (error) {
      message.error(extractError(error, "Không bắt đầu được đóng gói"));
    }
  }

  async function scan() {
    if (!active || !scanValue.trim()) return;
    try {
      const next = await scanPackOrder(active.id, scanValue.trim(), 1);
      setActive(next);
      setScanError(null);
      setScanOk(true);
      setScanValue("");
      requestAnimationFrame(() => scanRef.current?.focus());
    } catch (error) {
      setScanError(extractError(error, "Quét không hợp lệ"));
      setScanOk(false);
      setScanValue("");
      requestAnimationFrame(() => scanRef.current?.focus());
    }
  }

  if (!warehouseId) {
    return <WarehouseEmpty action="đóng gói" />;
  }

  return (
    <section>
      <PageHeader
        title="Đóng gói — Scan-to-Pack"
        description="Quét barcode/SKU để chống giao nhầm. Nút hoàn tất chỉ bật khi đủ 100%."
      />

      <FilterBar>
        <Select
          showSearch
          optionFilterProp="label"
          placeholder="Chọn đơn PICKED"
          style={{ minWidth: 320 }}
          options={pickedOrders.map((order) => ({
            value: order.id,
            label: `${order.soNumber} · ${order.customerName}`,
          }))}
          onChange={(value) => void start(value)}
        />
        <Button
          onClick={() => {
            const inProgress = rows.find((row) => row.status === "IN_PROGRESS");
            if (!inProgress) {
              message.info("Không có phiếu đóng gói đang mở");
              return;
            }
            void getPackOrder(inProgress.id).then(setActive);
          }}
        >
          Mở phiếu đang dở
        </Button>
      </FilterBar>

      {active && (
        <div className={`${stageClass} mb-5`}>
          <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="m-0 tabular text-lg font-semibold">{active.packNumber}</p>
              <p className="m-0 mt-1 text-sm text-[var(--muted)]">
                {active.soNumber} · {active.customerName}{" "}
                <StatusTag status={active.status} />
              </p>
            </div>
            <Button
              type="primary"
              disabled={!fullyPacked || active.status === "COMPLETED"}
              onClick={async () => {
                try {
                  const done = await completePackOrder(active.id);
                  setActive(done);
                  message.success("Đã hoàn tất đóng gói");
                  void loadLists();
                } catch (error) {
                  message.error(extractError(error, "Chưa đủ hàng để hoàn tất"));
                }
              }}
            >
              Hoàn tất đóng gói
            </Button>
          </div>

          <Progress
            percent={overall}
            status={scanError ? "exception" : overall >= 100 ? "success" : "active"}
            strokeColor={scanError ? "#EF4444" : overall >= 100 ? "#10B981" : "#2563EB"}
            strokeWidth={12}
            format={(percent) => `${percent}%`}
          />
          <p className="mt-2 text-sm text-[var(--muted)]">
            {packedQty}/{orderedQty} đơn vị đã quét
          </p>

          {active.status === "IN_PROGRESS" && (
            <form
              className="mt-4"
              onSubmit={(event) => {
                event.preventDefault();
                void scan();
              }}
            >
              <label className="mb-2 block text-sm font-medium text-[var(--body)]" htmlFor="scan-input">
                Quét mã vạch hoặc nhập SKU rồi nhấn Enter
              </label>
              <Input
                id="scan-input"
                ref={scanRef}
                autoFocus
                size="large"
                prefix={<BarcodeOutlined className="text-[var(--primary)]" />}
                value={scanValue}
                onChange={(event) => {
                  setScanValue(event.target.value);
                  setScanOk(false);
                }}
                placeholder="Quét mã vạch hoặc nhập SKU rồi nhấn Enter"
                className="scan-input font-mono"
              />
            </form>
          )}

          {scanError && <Alert className="mt-4" type="error" showIcon message={scanError} />}
          {scanOk && !scanError && <Alert className="mt-4" type="success" showIcon message="Đã ghi nhận 1 đơn vị" />}

          <div className="mt-4">
            <Table
              rowKey="id"
              pagination={false}
              size="middle"
              loading={loading}
              dataSource={progressItems}
              columns={[
                { title: "SKU", dataIndex: "sku", render: (v: string) => <span className="font-mono">{v}</span> },
                { title: "Sản phẩm", dataIndex: "productName" },
                {
                  title: "Đã quét / Cần quét",
                  render: (_, item: SalesOrderItem) => (
                    <span className="tabular">
                      {item.packedQty} / {item.orderedQty}
                    </span>
                  ),
                },
                {
                  title: "Tiến độ",
                  render: (_, item: SalesOrderItem) => {
                    const percent = item.orderedQty === 0 ? 0 : Math.round((item.packedQty / item.orderedQty) * 100);
                    return <Progress percent={percent} size="small" status={percent >= 100 ? "success" : "active"} />;
                  },
                },
              ]}
            />
          </div>
        </div>
      )}

      <AppCard padding="none">
        <div className="border-b border-[var(--border)] px-5 py-4">
          <h2 className="m-0 text-base font-semibold">Phiếu đóng gói gần đây</h2>
        </div>
        <Table
          rowKey="id"
          loading={loading}
          dataSource={rows}
          pagination={false}
          locale={{ emptyText: <EmptyState title="Chưa có phiếu đóng gói" description="Chọn đơn PICKED để bắt đầu scan-to-pack." /> }}
          columns={[
            { title: "Số pack", dataIndex: "packNumber", render: (v: string) => <span className="font-mono">{v}</span> },
            { title: "Đơn", dataIndex: "soNumber", render: (v: string) => <span className="font-mono">{v}</span> },
            { title: "Khách", dataIndex: "customerName" },
            {
              title: "Trạng thái",
              dataIndex: "status",
              render: (value: PackOrderStatus) => <StatusTag status={value} />,
            },
            {
              title: "",
              render: (_, record) => (
                <Button size="small" onClick={() => void getPackOrder(record.id).then(setActive)}>
                  Mở
                </Button>
              ),
            },
          ]}
        />
      </AppCard>
    </section>
  );
}
