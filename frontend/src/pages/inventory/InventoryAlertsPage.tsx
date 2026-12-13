import { Select, Table, Tabs, message } from "antd";
import { useEffect, useState } from "react";
import { getInventoryAlerts } from "../../api/inventory";
import { extractError } from "../../api/http";
import { PageHeader } from "../../components/PageHeader";
import { StatusTag } from "../../components/StatusTag";
import { WarehouseEmpty } from "../../components/WarehouseEmpty";
import { useAuthStore } from "../../store/auth-store";
import type { ExpiringBatch, LowStockItem } from "../../types/api";

export function InventoryAlertsPage() {
  const warehouseId = useAuthStore((state) => state.selectedWarehouseId);
  const [expiryDays, setExpiryDays] = useState(30);
  const [lowStock, setLowStock] = useState<LowStockItem[]>([]);
  const [expiring, setExpiring] = useState<ExpiringBatch[]>([]);
  const [loading, setLoading] = useState(false);

  async function load(days = expiryDays) {
    if (!warehouseId) return;
    setLoading(true);
    try {
      const data = await getInventoryAlerts(days);
      setLowStock(data.lowStockItems);
      setExpiring(data.expiringBatches);
    } catch (error) {
      message.error(extractError(error, "Không tải được cảnh báo kho"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(expiryDays);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseId]);

  if (!warehouseId) {
    return <WarehouseEmpty action="xem cảnh báo tồn kho" />;
  }

  return (
    <section>
      <PageHeader
        title="Cảnh báo kho"
        description="Low stock theo min stock. Hết hạn theo ngày của lô còn tồn."
      />
      <Tabs
        items={[
          {
            key: "low",
            label: `Sắp hết hàng (${lowStock.length})`,
            children: (
              <Table
                rowKey="productId"
                loading={loading}
                dataSource={lowStock}
                pagination={false}
                columns={[
                  { title: "SKU", dataIndex: "sku", render: (v: string) => <span className="font-mono">{v}</span> },
                  { title: "Tên", dataIndex: "productName" },
                  { title: "Available", dataIndex: "totalAvailable" },
                  { title: "Min", dataIndex: "minStockLevel" },
                  { title: "Đơn vị", dataIndex: "unitOfMeasure" },
                ]}
              />
            ),
          },
          {
            key: "expiry",
            label: `Sắp hết hạn / Đã hết hạn (${expiring.length})`,
            children: (
              <div>
                <Select
                  className="mb-4"
                  value={expiryDays}
                  style={{ width: 220 }}
                  onChange={(value) => {
                    setExpiryDays(value);
                    void load(value);
                  }}
                  options={[7, 15, 30, 60].map((value) => ({ value, label: `${value} ngày` }))}
                />
                <Table
                  rowKey="batchId"
                  loading={loading}
                  dataSource={expiring}
                  pagination={false}
                  columns={[
                    { title: "SKU", dataIndex: "sku", render: (v: string) => <span className="font-mono">{v}</span> },
                    { title: "Tên", dataIndex: "productName" },
                    { title: "Lô", dataIndex: "batchNumber", render: (v: string) => <span className="font-mono">{v}</span> },
                    { title: "Hết hạn", dataIndex: "expiryDate" },
                    { title: "On hand", dataIndex: "quantityOnHand" },
                    {
                      title: "Còn lại",
                      dataIndex: "daysUntilExpiry",
                      render: (days: number) =>
                        days < 0 ? (
                          <StatusTag status="CANCELLED" label={`Hết hạn ${Math.abs(days)} ngày`} />
                        ) : (
                          <StatusTag status="PENDING" label={`${days} ngày`} />
                        ),
                    },
                  ]}
                />
              </div>
            ),
          },
        ]}
      />
    </section>
  );
}
