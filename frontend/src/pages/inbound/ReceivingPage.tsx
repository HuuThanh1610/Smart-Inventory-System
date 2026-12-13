import { Button, DatePicker, Form, Input, InputNumber, Modal, Select, Space, Table, message } from "antd";
import { useEffect, useState } from "react";
import { createGoodsReceipt, getPurchaseOrder, listGoodsReceipts, listPurchaseOrders } from "../../api/inbound";
import { listLocations } from "../../api/locations";
import { listZones } from "../../api/zones";
import { extractError } from "../../api/http";
import { PageHeader } from "../../components/PageHeader";
import { StatusTag } from "../../components/StatusTag";
import { WarehouseEmpty } from "../../components/WarehouseEmpty";
import { useAuthStore } from "../../store/auth-store";
import type { GoodsReceipt, Location, PurchaseOrder, PurchaseOrderItem } from "../../types/api";

export function ReceivingPage() {
  const warehouseId = useAuthStore((state) => state.selectedWarehouseId);
  const [rows, setRows] = useState<GoodsReceipt[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [selectedPo, setSelectedPo] = useState<PurchaseOrder | null>(null);
  const [receivingLocations, setReceivingLocations] = useState<Location[]>([]);
  const [form] = Form.useForm();

  async function load(nextPage = page) {
    if (!warehouseId) return;
    setLoading(true);
    try {
      const data = await listGoodsReceipts({ page: nextPage - 1, size: 10 });
      setRows(data.items);
      setTotal(data.totalElements);
    } catch (error) {
      message.error(extractError(error, "Không tải được phiếu GRN"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(1);
    if (!warehouseId) return;
    void listPurchaseOrders({ size: 50 }).then((data) => {
      setPos(data.items.filter((item) => item.status === "CONFIRMED" || item.status === "PARTIALLY_RECEIVED"));
    });
    void Promise.all([
      listZones(warehouseId, { type: "RECEIVING", size: 100 }),
      listLocations(warehouseId, { size: 100 }),
    ]).then(([zones, locations]) => {
      const receivingZoneIds = new Set(zones.items.map((zone) => zone.id));
      setReceivingLocations(locations.items.filter((item) => receivingZoneIds.has(item.zoneId)));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseId]);

  if (!warehouseId) {
    return <WarehouseEmpty action="nhận hàng" />;
  }

  return (
    <section>
      <PageHeader
        title="Nhận hàng / GRN"
        description="Nhận hàng vào dock RECEIVING. Hàng BATCH bắt buộc nhập số lô (hoặc hệ thống tự sinh)."
        extra={
          <Button
            type="primary"
            onClick={() => {
              form.resetFields();
              setSelectedPo(null);
              setOpen(true);
            }}
          >
            Receive Goods
          </Button>
        }
      />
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
            void load(next);
          },
        }}
        columns={[
          { title: "GRN", dataIndex: "grnNumber", render: (v: string) => <span className="font-mono">{v}</span> },
          { title: "PO", dataIndex: "poNumber", render: (v: string) => <span className="font-mono">{v}</span> },
          { title: "Dock", dataIndex: "receivingLocationCode" },
          { title: "Người nhận", dataIndex: "receivedBy" },
          {
            title: "Trạng thái",
            dataIndex: "status",
            render: (value: string) => <StatusTag status={value} />,
          },
        ]}
      />

      <Modal
        title="Receive goods"
        open={open}
        onCancel={() => setOpen(false)}
        onOk={() => form.submit()}
        width={820}
        destroyOnClose
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={async (values: {
            purchaseOrderId: string;
            receivingLocationId: string;
            note?: string;
            items: {
              purchaseOrderItemId: string;
              receivedQty: number;
              batchNumber?: string;
              expiryDate?: { format: (v: string) => string };
            }[];
          }) => {
            try {
              await createGoodsReceipt({
                purchaseOrderId: values.purchaseOrderId,
                receivingLocationId: values.receivingLocationId,
                note: values.note,
                items: (values.items ?? [])
                  .filter((item) => item.receivedQty > 0)
                  .map((item) => ({
                    purchaseOrderItemId: item.purchaseOrderItemId,
                    receivedQty: item.receivedQty,
                    batchNumber: item.batchNumber,
                    expiryDate: item.expiryDate ? item.expiryDate.format("YYYY-MM-DD") : undefined,
                  })),
              });
              message.success("Đã tạo GRN và put-away task");
              setOpen(false);
              void load(1);
            } catch (error) {
              message.error(extractError(error, "Không nhận hàng được"));
            }
          }}
        >
          <Form.Item name="purchaseOrderId" label="Purchase order" rules={[{ required: true }]}>
            <Select
              placeholder="PO CONFIRMED / PARTIALLY_RECEIVED"
              options={pos.map((po) => ({ value: po.id, label: `${po.poNumber} · ${po.supplierName}` }))}
              onChange={async (id) => {
                const po = await getPurchaseOrder(id);
                setSelectedPo(po);
                form.setFieldsValue({
                  items: po.items
                    .filter((item) => item.remainingQty > 0)
                    .map((item) => ({
                      purchaseOrderItemId: item.id,
                      receivedQty: item.remainingQty,
                      sku: item.sku,
                      trackingType: item.trackingType,
                    })),
                });
              }}
            />
          </Form.Item>
          <Form.Item name="receivingLocationId" label="Receiving dock" rules={[{ required: true }]}>
            <Select
              options={receivingLocations.map((location) => ({
                value: location.id,
                label: `${location.code} · ${location.zoneCode}`,
              }))}
            />
          </Form.Item>
          <Form.Item name="note" label="Ghi chú">
            <Input />
          </Form.Item>
          {selectedPo ? (
            <Form.List name="items">
              {(fields) => (
                <Table
                  rowKey={(row) => String(row.key)}
                  pagination={false}
                  size="small"
                  dataSource={fields}
                  columns={[
                    {
                      title: "SKU",
                      render: (_, field) => {
                        const item = selectedPo.items.find(
                          (candidate) =>
                            candidate.id === form.getFieldValue(["items", field.name, "purchaseOrderItemId"]),
                        );
                        return <span className="font-mono">{item?.sku}</span>;
                      },
                    },
                    {
                      title: "SL nhận",
                      render: (_, field) => (
                        <Form.Item name={[field.name, "receivedQty"]} className="!mb-0">
                          <InputNumber min={0} />
                        </Form.Item>
                      ),
                    },
                    {
                      title: "Batch",
                      render: (_, field) => {
                        const item = lineOf(selectedPo, form.getFieldValue(["items", field.name, "purchaseOrderItemId"]));
                        return item?.trackingType === "BATCH" || item?.trackingType === "SERIAL" ? (
                          <Space>
                            <Form.Item name={[field.name, "batchNumber"]} className="!mb-0">
                              <Input placeholder="Số lô (trống = tự sinh)" />
                            </Form.Item>
                            <Form.Item name={[field.name, "expiryDate"]} className="!mb-0">
                              <DatePicker placeholder="HSD" />
                            </Form.Item>
                          </Space>
                        ) : (
                          <span className="text-[var(--muted)]">Không theo lô</span>
                        );
                      },
                    },
                  ]}
                />
              )}
            </Form.List>
          ) : (
            <p className="m-0 text-sm text-[var(--muted)]">Chọn PO để nhập số lượng thực nhận.</p>
          )}
        </Form>
      </Modal>
    </section>
  );
}

function lineOf(po: PurchaseOrder, itemId: string): PurchaseOrderItem | undefined {
  return po.items.find((item) => item.id === itemId);
}
