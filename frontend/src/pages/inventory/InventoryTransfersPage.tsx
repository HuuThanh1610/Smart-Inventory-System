import { Button, Form, Input, InputNumber, Modal, Select, Space, Table, message } from "antd";
import { useEffect, useState } from "react";
import { listInventoryStocks } from "../../api/inventory";
import { listLocations } from "../../api/locations";
import {
  cancelTransfer,
  createWarehouseTransfer,
  getTransfer,
  listTransfers,
  receiveTransfer,
  shipTransfer,
} from "../../api/transfers";
import { extractError } from "../../api/http";
import { FilterBar } from "../../components/FilterBar";
import { PageHeader } from "../../components/PageHeader";
import { StatusTag } from "../../components/StatusTag";
import { WarehouseEmpty } from "../../components/WarehouseEmpty";
import { useAuthStore } from "../../store/auth-store";
import type { InventoryStock, Location, StockTransfer, TransferStatus, TransferType } from "../../types/api";

const transferStatuses: TransferStatus[] = ["DRAFT", "IN_TRANSIT", "COMPLETED", "CANCELLED"];

const typeLabel: Record<TransferType, string> = {
  BIN_TO_BIN: "Bin-to-Bin",
  WAREHOUSE_TO_WAREHOUSE: "Liên kho",
};

export function InventoryTransfersPage() {
  const warehouseId = useAuthStore((state) => state.selectedWarehouseId);
  const user = useAuthStore((state) => state.user);
  const canEdit = user?.role === "SUPER_ADMIN" || user?.role === "WAREHOUSE_MANAGER";
  const [rows, setRows] = useState<StockTransfer[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<TransferStatus | undefined>();
  const [loading, setLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [detail, setDetail] = useState<StockTransfer | null>(null);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [stocks, setStocks] = useState<InventoryStock[]>([]);
  const [destLocations, setDestLocations] = useState<Location[]>([]);
  const [form] = Form.useForm();
  const [receiveForm] = Form.useForm();

  const otherWarehouses = (user?.warehouses ?? []).filter((warehouse) => warehouse.id !== warehouseId);

  async function load(nextPage = page, nextStatus = status) {
    if (!warehouseId) return;
    setLoading(true);
    try {
      const data = await listTransfers({ status: nextStatus, page: nextPage - 1, size: 10 });
      setRows(data.items);
      setTotal(data.totalElements);
    } catch (error) {
      message.error(extractError(error, "Không tải được phiếu chuyển"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    void load(1, status);
    if (!warehouseId) return;
    void listInventoryStocks({ onlyAvailable: true, size: 100 })
      .then((data) => setStocks(data.items))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseId]);

  if (!warehouseId) {
    return <WarehouseEmpty action="xem phiếu chuyển" />;
  }

  async function openReceive(record: StockTransfer) {
    try {
      const full = await getTransfer(record.id);
      setDetail(full);
      const locations = await listLocations(full.toWarehouseId, { size: 200 });
      setDestLocations(locations.items);
      receiveForm.setFieldsValue({
        items: full.items.map((item) => ({
          itemId: item.id,
          toLocationId: item.toLocationId,
        })),
      });
      setReceiveOpen(true);
    } catch (error) {
      message.error(extractError(error, "Không tải được phiếu nhận"));
    }
  }

  return (
    <section>
      <PageHeader
        title="Chuyển kho"
        description="Bin-to-bin hoàn tất ngay. Liên kho: tạo DRAFT → Xuất chuyển ở kho nguồn → Nhận hàng ở kho đích."
        extra={
          canEdit ? (
            <Button
              type="primary"
              onClick={() => {
                form.resetFields();
                form.setFieldsValue({ items: [{}] });
                setCreateOpen(true);
              }}
            >
              Tạo phiếu chuyển liên kho
            </Button>
          ) : null
        }
      />
      <FilterBar>
        <Select
          allowClear
          placeholder="Lọc trạng thái"
          style={{ width: 220 }}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
            void load(1, value);
          }}
          options={transferStatuses.map((value) => ({ value, label: value }))}
        />
      </FilterBar>
      <Table
        rowKey="id"
        loading={loading}
        dataSource={rows}
        pagination={{
          current: page,
          total,
          pageSize: 10,
          onChange: (next) => {
            setPage(next);
            void load(next, status);
          },
        }}
        columns={[
          {
            title: "Số phiếu",
            dataIndex: "transferNumber",
            render: (v: string) => <span className="font-mono">{v}</span>,
          },
          {
            title: "Loại",
            dataIndex: "transferType",
            render: (value: TransferType) => <StatusTag status={value} label={typeLabel[value]} />,
          },
          {
            title: "Chiều chuyển",
            render: (_, record) => (
              <span className="font-mono">
                {record.fromWarehouseCode} → {record.toWarehouseCode}
              </span>
            ),
          },
          {
            title: "Trạng thái",
            dataIndex: "status",
            render: (value: TransferStatus) => <StatusTag status={value} />,
          },
          {
            title: "",
            render: (_, record) => (
              <Space wrap>
                <Button
                  size="small"
                  onClick={async () => {
                    try {
                      setDetail(await getTransfer(record.id));
                    } catch (error) {
                      message.error(extractError(error, "Không tải được chi tiết phiếu"));
                    }
                  }}
                >
                  Chi tiết
                </Button>
                {record.transferType === "WAREHOUSE_TO_WAREHOUSE"
                  && record.status === "DRAFT"
                  && record.fromWarehouseId === warehouseId && (
                    <Button
                      size="small"
                      type="primary"
                      onClick={async () => {
                        try {
                          await shipTransfer(record.id);
                          message.success("Đã xuất chuyển");
                          void load(page, status);
                        } catch (error) {
                          message.error(extractError(error, "Không xuất chuyển được"));
                        }
                      }}
                    >
                      Xuất chuyển
                    </Button>
                  )}
                {record.transferType === "WAREHOUSE_TO_WAREHOUSE"
                  && record.status === "IN_TRANSIT"
                  && record.toWarehouseId === warehouseId && (
                    <Button size="small" type="primary" onClick={() => void openReceive(record)}>
                      Nhận hàng
                    </Button>
                  )}
                {canEdit && record.status === "DRAFT" && record.fromWarehouseId === warehouseId && (
                  <Button
                    size="small"
                    danger
                    onClick={async () => {
                      try {
                        await cancelTransfer(record.id);
                        message.success("Đã hủy phiếu");
                        void load(page, status);
                      } catch (error) {
                        message.error(extractError(error, "Không hủy được phiếu"));
                      }
                    }}
                  >
                    Hủy
                  </Button>
                )}
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title="Tạo phiếu chuyển liên kho"
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={() => form.submit()}
        width={820}
        destroyOnClose
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={async (values: {
            toWarehouseId: string;
            note?: string;
            items: { stockId: string; quantity: number; toLocationId?: string }[];
          }) => {
            try {
              const items = values.items.map((line) => {
                const stock = stocks.find((item) => item.id === line.stockId);
                if (!stock) {
                  throw new Error("Chọn dòng tồn kho nguồn");
                }
                return {
                  productId: stock.productId,
                  batchId: stock.batchId,
                  fromLocationId: stock.locationId,
                  toLocationId: line.toLocationId,
                  quantity: line.quantity,
                };
              });
              await createWarehouseTransfer({
                toWarehouseId: values.toWarehouseId,
                note: values.note,
                items,
              });
              message.success("Đã tạo phiếu DRAFT");
              setCreateOpen(false);
              void load(1, status);
            } catch (error) {
              message.error(extractError(error, "Không tạo được phiếu chuyển"));
            }
          }}
        >
          <Form.Item name="toWarehouseId" label="Kho đích" rules={[{ required: true, message: "Chọn kho đích" }]}>
            <Select
              options={otherWarehouses.map((warehouse) => ({
                value: warehouse.id,
                label: `${warehouse.code} · ${warehouse.name}`,
              }))}
              onChange={async (value) => {
                try {
                  const data = await listLocations(value, { size: 200 });
                  setDestLocations(data.items);
                } catch {
                  setDestLocations([]);
                }
              }}
            />
          </Form.Item>
          <Form.Item name="note" label="Ghi chú">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.List name="items">
            {(fields, { add, remove }) => (
              <div className="space-y-3">
                {fields.map((field) => (
                  <Space key={field.key} align="baseline" wrap className="w-full">
                    <Form.Item
                      {...field}
                      name={[field.name, "stockId"]}
                      rules={[{ required: true, message: "Chọn tồn nguồn" }]}
                    >
                      <Select
                        showSearch
                        optionFilterProp="label"
                        style={{ minWidth: 320 }}
                        placeholder="Tồn nguồn"
                        options={stocks.map((stock) => ({
                          value: stock.id,
                          label: `${stock.sku} · ${stock.locationCode} · ${stock.quantityAvailable}${stock.batchNumber ? ` · ${stock.batchNumber}` : ""}`,
                        }))}
                      />
                    </Form.Item>
                    <Form.Item
                      {...field}
                      name={[field.name, "quantity"]}
                      rules={[{ required: true, message: "Nhập SL" }]}
                    >
                      <InputNumber min={0.001} placeholder="SL" />
                    </Form.Item>
                    <Form.Item {...field} name={[field.name, "toLocationId"]}>
                      <Select
                        allowClear
                        placeholder="Kệ đích (tuỳ chọn)"
                        style={{ minWidth: 180 }}
                        options={destLocations.map((location) => ({
                          value: location.id,
                          label: location.code,
                        }))}
                      />
                    </Form.Item>
                    {fields.length > 1 && (
                      <Button type="link" danger onClick={() => remove(field.name)}>
                        Xóa
                      </Button>
                    )}
                  </Space>
                ))}
                <Button onClick={() => add({})}>Thêm dòng</Button>
              </div>
            )}
          </Form.List>
        </Form>
      </Modal>

      <Modal
        title={detail?.transferNumber}
        open={Boolean(detail) && !receiveOpen}
        onCancel={() => setDetail(null)}
        footer={null}
        width={760}
      >
        {detail && (
          <div className="space-y-3">
            <p className="m-0">
              <span className="font-mono">
                {detail.fromWarehouseCode} → {detail.toWarehouseCode}
              </span>{" "}
              · <StatusTag status={detail.transferType} label={typeLabel[detail.transferType]} />
              <StatusTag status={detail.status} />
            </p>
            <Table
              rowKey="id"
              pagination={false}
              size="small"
              dataSource={detail.items}
              columns={[
                { title: "SKU", dataIndex: "sku", render: (v: string) => <span className="font-mono">{v}</span> },
                { title: "Lô", dataIndex: "batchNumber", render: (v?: string) => v ?? "—" },
                { title: "Từ", dataIndex: "fromLocationCode", render: (v: string) => <span className="font-mono">{v}</span> },
                { title: "Đến", dataIndex: "toLocationCode", render: (v?: string) => v ?? "chưa chốt" },
                { title: "SL", dataIndex: "quantity" },
              ]}
            />
          </div>
        )}
      </Modal>

      <Modal
        title={`Nhận hàng ${detail?.transferNumber ?? ""}`}
        open={receiveOpen}
        onCancel={() => {
          setReceiveOpen(false);
          setDetail(null);
        }}
        onOk={() => receiveForm.submit()}
        destroyOnClose
        width={720}
      >
        {detail && (
          <Form
            form={receiveForm}
            layout="vertical"
            onFinish={async (values: { items: { itemId: string; toLocationId: string }[] }) => {
              try {
                await receiveTransfer(detail.id, values.items);
                message.success("Đã nhận hàng");
                setReceiveOpen(false);
                setDetail(null);
                void load(page, status);
              } catch (error) {
                message.error(extractError(error, "Không nhận hàng được"));
              }
            }}
          >
            <Form.List name="items">
              {(fields) => (
                <div className="space-y-3">
                  {fields.map((field, index) => {
                    const item = detail.items[index];
                    return (
                      <div key={field.key} className="grid gap-2 sm:grid-cols-[1fr_220px]">
                        <p className="m-0 font-mono text-sm">
                          {item?.sku} · {item?.quantity} · từ {item?.fromLocationCode}
                        </p>
                        <Form.Item name={[field.name, "itemId"]} hidden>
                          <Input />
                        </Form.Item>
                        <Form.Item
                          name={[field.name, "toLocationId"]}
                          rules={[{ required: true, message: "Chọn kệ nhận" }]}
                        >
                          <Select
                            placeholder="Kệ nhận"
                            options={destLocations.map((location) => ({
                              value: location.id,
                              label: location.code,
                            }))}
                          />
                        </Form.Item>
                      </div>
                    );
                  })}
                </div>
              )}
            </Form.List>
          </Form>
        )}
      </Modal>
    </section>
  );
}
