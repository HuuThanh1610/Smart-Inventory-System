import { Button, Form, Input, InputNumber, Modal, Select, Table, message } from "antd";
import { useEffect, useState } from "react";
import { downloadReport } from "../../api/dashboard";
import { listInventoryStocks, listInventorySummary } from "../../api/inventory";
import { listLocations } from "../../api/locations";
import { createBinToBinTransfer } from "../../api/transfers";
import { listZones } from "../../api/zones";
import { extractError } from "../../api/http";
import { FilterBar } from "../../components/FilterBar";
import { PageHeader } from "../../components/PageHeader";
import { StatusTag } from "../../components/StatusTag";
import { WarehouseEmpty } from "../../components/WarehouseEmpty";
import { useAuthStore } from "../../store/auth-store";
import type { InventoryStock, InventorySummary, Location, Zone } from "../../types/api";

export function InventoryStocksPage() {
  const warehouseId = useAuthStore((state) => state.selectedWarehouseId);
  const [mode, setMode] = useState<"summary" | "detail">("summary");
  const [keyword, setKeyword] = useState("");
  const [zoneId, setZoneId] = useState<string | undefined>();
  const [zones, setZones] = useState<Zone[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [summaries, setSummaries] = useState<InventorySummary[]>([]);
  const [stocks, setStocks] = useState<InventoryStock[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [moving, setMoving] = useState<InventoryStock | null>(null);
  const [form] = Form.useForm();

  async function load(nextPage = page, nextMode = mode, nextKeyword = keyword, nextZone = zoneId) {
    if (!warehouseId) return;
    setLoading(true);
    try {
      if (nextMode === "summary") {
        const data = await listInventorySummary({ keyword: nextKeyword || undefined, page: nextPage - 1, size: 10 });
        setSummaries(data.items);
        setTotal(data.totalElements);
      } else {
        const data = await listInventoryStocks({
          keyword: nextKeyword || undefined,
          zoneId: nextZone,
          page: nextPage - 1,
          size: 10,
          onlyAvailable: true,
        });
        setStocks(data.items);
        setTotal(data.totalElements);
      }
    } catch (error) {
      message.error(extractError(error, "Không tải được tồn kho"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    void load(1, mode, keyword, zoneId);
    if (!warehouseId) return;
    void listZones(warehouseId, { size: 100 }).then((data) => setZones(data.items)).catch(() => undefined);
    void listLocations(warehouseId, { size: 200 }).then((data) => setLocations(data.items)).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseId, mode]);

  if (!warehouseId) {
    return <WarehouseEmpty action="xem tồn kho" />;
  }

  return (
    <section>
      <PageHeader
        title="Tồn kho"
        description="Theo kho đang chọn. Chuyển kệ nhanh trừ nguồn / cộng đích trong một bước."
      />
      <FilterBar
        extra={
          <>
            <Button onClick={() => void downloadReport("/reports/inventory-stocks/export?format=xlsx", "inventory-stocks.xlsx").catch((error) => message.error(extractError(error, "Không xuất Excel")))}>
              Xuất Excel
            </Button>
            <Button onClick={() => void downloadReport("/reports/inventory-stocks/export?format=csv", "inventory-stocks.csv").catch((error) => message.error(extractError(error, "Không xuất CSV")))}>
              Xuất CSV
            </Button>
          </>
        }
      >
        <Select
          value={mode}
          style={{ width: 220 }}
          onChange={(value) => {
            setMode(value);
            setPage(1);
          }}
          options={[
            { value: "summary", label: "Tổng hợp theo SKU" },
            { value: "detail", label: "Chi tiết vị trí & lô" },
          ]}
        />
        <Input.Search
          allowClear
          placeholder="SKU / tên sản phẩm"
          style={{ width: 240 }}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          onSearch={(value) => {
            setKeyword(value);
            setPage(1);
            void load(1, mode, value, zoneId);
          }}
        />
        {mode === "detail" && (
          <Select
            allowClear
            placeholder="Lọc zone"
            style={{ width: 200 }}
            value={zoneId}
            onChange={(value) => {
              setZoneId(value);
              setPage(1);
              void load(1, mode, keyword, value);
            }}
            options={zones.map((zone) => ({ value: zone.id, label: `${zone.code} · ${zone.name}` }))}
          />
        )}
      </FilterBar>

      {mode === "summary" ? (
        <Table
          rowKey="productId"
          loading={loading}
          dataSource={summaries}
          pagination={{
            current: page,
            total,
            pageSize: 10,
            onChange: (next) => {
              setPage(next);
              void load(next, mode, keyword, zoneId);
            },
          }}
          columns={[
            { title: "SKU", dataIndex: "sku", render: (v: string) => <span className="font-mono">{v}</span> },
            { title: "Tên", dataIndex: "productName" },
            { title: "On hand", dataIndex: "totalOnHand" },
            { title: "Allocated", dataIndex: "totalAllocated" },
            { title: "Available", dataIndex: "totalAvailable" },
            { title: "Min", dataIndex: "minStockLevel" },
            {
              title: "Cảnh báo",
              dataIndex: "lowStock",
              render: (low: boolean) => (low ? <StatusTag status="PENDING" label="Sắp hết hàng" /> : "—"),
            },
          ]}
        />
      ) : (
        <Table
          rowKey="id"
          loading={loading}
          dataSource={stocks}
          pagination={{
            current: page,
            total,
            pageSize: 10,
            onChange: (next) => {
              setPage(next);
              void load(next, mode, keyword, zoneId);
            },
          }}
          columns={[
            { title: "SKU", dataIndex: "sku", render: (v: string) => <span className="font-mono">{v}</span> },
            { title: "Tên", dataIndex: "productName" },
            { title: "Zone", dataIndex: "zoneCode", render: (v: string) => <span className="font-mono">{v}</span> },
            { title: "Vị trí", dataIndex: "locationCode", render: (v: string) => <span className="font-mono">{v}</span> },
            { title: "Lô", dataIndex: "batchNumber", render: (v?: string) => v ?? "—" },
            { title: "On hand", dataIndex: "quantityOnHand" },
            { title: "Available", dataIndex: "quantityAvailable" },
            {
              title: "",
              render: (_, record) => (
                <Button
                  size="small"
                  disabled={record.quantityAvailable <= 0}
                  onClick={() => {
                    setMoving(record);
                    form.resetFields();
                    form.setFieldsValue({ quantity: record.quantityAvailable });
                  }}
                >
                  Chuyển kệ nhanh
                </Button>
              ),
            },
          ]}
        />
      )}

      <Modal
        title="Chuyển kệ nhanh"
        open={Boolean(moving)}
        onCancel={() => setMoving(null)}
        onOk={() => form.submit()}
        destroyOnClose
      >
        {moving && (
          <Form
            form={form}
            layout="vertical"
            onFinish={async (values: { toLocationId: string; quantity: number; note?: string }) => {
              try {
                await createBinToBinTransfer({
                  productId: moving.productId,
                  batchId: moving.batchId,
                  fromLocationId: moving.locationId,
                  toLocationId: values.toLocationId,
                  quantity: values.quantity,
                  note: values.note,
                });
                message.success("Đã chuyển kệ");
                setMoving(null);
                void load(page, mode, keyword, zoneId);
              } catch (error) {
                message.error(extractError(error, "Không chuyển kệ được"));
              }
            }}
          >
            <p className="mb-3 font-mono text-sm">
              {moving.sku} · {moving.locationCode} · available {moving.quantityAvailable}
            </p>
            <Form.Item name="toLocationId" label="Kệ đích" rules={[{ required: true, message: "Chọn kệ đích" }]}>
              <Select
                showSearch
                optionFilterProp="label"
                options={locations
                  .filter((location) => location.id !== moving.locationId)
                  .map((location) => ({
                    value: location.id,
                    label: `${location.code} · ${location.zoneCode}`,
                  }))}
              />
            </Form.Item>
            <Form.Item name="quantity" label="Số lượng" rules={[{ required: true }]}>
              <InputNumber min={0.001} max={moving.quantityAvailable} className="w-full" />
            </Form.Item>
            <Form.Item name="note" label="Ghi chú">
              <Input.TextArea rows={2} />
            </Form.Item>
          </Form>
        )}
      </Modal>
    </section>
  );
}
