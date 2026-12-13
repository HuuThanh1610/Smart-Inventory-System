import { Button, Form, Input, InputNumber, Modal, Select, Space, Table, message } from "antd";
import { useEffect, useState } from "react";
import { createReturn, getReturn, inspectReturn, listReturns } from "../../api/returns";
import { listSalesOrders } from "../../api/outbound";
import { listProducts } from "../../api/products";
import { listLocations } from "../../api/locations";
import { listZones } from "../../api/zones";
import { extractError } from "../../api/http";
import { FilterBar } from "../../components/FilterBar";
import { PageHeader } from "../../components/PageHeader";
import { StatusTag } from "../../components/StatusTag";
import { WarehouseEmpty } from "../../components/WarehouseEmpty";
import { useAuthStore } from "../../store/auth-store";
import type { Location, Product, ReturnOrder, ReturnReason, ReturnStatus, SalesOrder } from "../../types/api";

const returnStatuses: ReturnStatus[] = ["RECEIVED", "COMPLETED", "CANCELLED"];

const reasonLabel: Record<ReturnReason, string> = {
  COD_REFUSED: "Bom hàng COD",
  DAMAGED: "Hỏng",
  WRONG_ITEM: "Sai hàng",
  CUSTOMER_CHANGE_MIND: "Khách đổi ý",
  OTHER: "Khác",
};

export function ReturnsPage() {
  const warehouseId = useAuthStore((state) => state.selectedWarehouseId);
  const [rows, setRows] = useState<ReturnOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<ReturnStatus | undefined>();
  const [loading, setLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [inspectOpen, setInspectOpen] = useState(false);
  const [detail, setDetail] = useState<ReturnOrder | null>(null);
  const [shipped, setShipped] = useState<SalesOrder[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [storageLocations, setStorageLocations] = useState<Location[]>([]);
  const [form] = Form.useForm();
  const [inspectForm] = Form.useForm();

  async function load(nextPage = page, nextStatus = status) {
    if (!warehouseId) return;
    setLoading(true);
    try {
      const data = await listReturns({ status: nextStatus, page: nextPage - 1, size: 10 });
      setRows(data.items);
      setTotal(data.totalElements);
    } catch (error) {
      message.error(extractError(error, "Không tải được phiếu hoàn"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    void load(1, status);
    if (!warehouseId) return;
    void listSalesOrders({ status: "SHIPPED", size: 50 })
      .then((data) => setShipped(data.items))
      .catch(() => undefined);
    void listProducts({ size: 100 })
      .then((data) => setProducts(data.items))
      .catch(() => undefined);
    void Promise.all([listZones(warehouseId, { type: "STORAGE", size: 100 }), listLocations(warehouseId, { size: 200 })])
      .then(([zones, locations]) => {
        const ids = new Set(zones.items.map((zone) => zone.id));
        setStorageLocations(locations.items.filter((item) => ids.has(item.zoneId)));
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseId]);

  if (!warehouseId) {
    return <WarehouseEmpty action="xử lý hàng hoàn" />;
  }

  return (
    <section>
      <PageHeader
        title="Hàng hoàn / RMA"
        description="Tiếp nhận vào QUARANTINE, QC rồi nhập lại kệ hoặc xuất hủy."
        extra={
          <Button
            type="primary"
            onClick={() => {
              form.resetFields();
              form.setFieldsValue({ reason: "COD_REFUSED", items: [{ returnedQty: 1 }] });
              setCreateOpen(true);
            }}
          >
            Tiếp nhận hàng hoàn
          </Button>
        }
      />
      <FilterBar>
        <Select
          allowClear
          placeholder="Trạng thái"
          style={{ width: 180 }}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
            void load(1, value);
          }}
          options={returnStatuses.map((value) => ({ value, label: value }))}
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
          { title: "Mã RMA", dataIndex: "rmaNumber", render: (v: string) => <span className="font-mono">{v}</span> },
          { title: "Đơn xuất", dataIndex: "soNumber", render: (v?: string) => v ? <span className="font-mono">{v}</span> : "—" },
          { title: "Lý do", dataIndex: "reason", render: (value: ReturnReason) => reasonLabel[value] },
          {
            title: "Trạng thái",
            dataIndex: "status",
            render: (value: ReturnStatus) => <StatusTag status={value} />,
          },
          {
            title: "",
            render: (_, record) => (
              <Space>
                <Button
                  size="small"
                  onClick={async () => {
                    try {
                      setDetail(await getReturn(record.id));
                    } catch (error) {
                      message.error(extractError(error, "Không tải được chi tiết RMA"));
                    }
                  }}
                >
                  Chi tiết
                </Button>
                {record.status === "RECEIVED" && (
                  <Button
                    size="small"
                    type="primary"
                    onClick={async () => {
                      try {
                        const full = await getReturn(record.id);
                        setDetail(full);
                        inspectForm.setFieldsValue({
                          items: full.items.map((item) => ({
                            itemId: item.id,
                            goodQty: item.returnedQty,
                            damagedQty: 0,
                          })),
                        });
                        setInspectOpen(true);
                      } catch (error) {
                        message.error(extractError(error, "Không mở được phiếu QC"));
                      }
                    }}
                  >
                    Kiểm định
                  </Button>
                )}
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title="Tiếp nhận hàng hoàn"
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={() => form.submit()}
        width={760}
        destroyOnClose
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={async (values: {
            salesOrderId?: string;
            reason: ReturnReason;
            note?: string;
            items: { productId: string; returnedQty: number }[];
          }) => {
            try {
              await createReturn({
                salesOrderId: values.salesOrderId,
                reason: values.reason,
                note: values.note,
                items: values.salesOrderId ? undefined : values.items,
              });
              message.success("Đã nhận hàng hoàn vào QUARANTINE");
              setCreateOpen(false);
              void load(1, status);
            } catch (error) {
              message.error(extractError(error, "Không nhận được hàng hoàn"));
            }
          }}
        >
          <Form.Item name="salesOrderId" label="Đơn đã xuất (tuỳ chọn)">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Chọn SO đã SHIPPED hoặc nhập tay SKU"
              options={shipped.map((order) => ({
                value: order.id,
                label: `${order.soNumber} · ${order.customerName}`,
              }))}
            />
          </Form.Item>
          <Form.Item name="reason" label="Lý do hoàn" rules={[{ required: true }]}>
            <Select options={Object.entries(reasonLabel).map(([value, label]) => ({ value, label }))} />
          </Form.Item>
          <Form.Item name="note" label="Ghi chú">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.List name="items">
            {(fields, { add, remove }) => (
              <div className="space-y-3">
                {fields.map((field) => (
                  <Space key={field.key} align="baseline" className="w-full">
                    <Form.Item {...field} name={[field.name, "productId"]} rules={[{ required: true, message: "Chọn SKU" }]}>
                      <Select
                        showSearch
                        optionFilterProp="label"
                        style={{ minWidth: 320 }}
                        placeholder="Sản phẩm"
                        options={products.map((product) => ({
                          value: product.id,
                          label: `${product.sku} · ${product.name}`,
                        }))}
                      />
                    </Form.Item>
                    <Form.Item {...field} name={[field.name, "returnedQty"]} rules={[{ required: true }]}>
                      <InputNumber min={0.001} placeholder="SL" />
                    </Form.Item>
                    {fields.length > 1 && (
                      <Button type="link" danger onClick={() => remove(field.name)}>
                        Xóa
                      </Button>
                    )}
                  </Space>
                ))}
                <Button onClick={() => add({ returnedQty: 1 })}>Thêm dòng</Button>
              </div>
            )}
          </Form.List>
        </Form>
      </Modal>

      <Modal
        title={detail ? `QC ${detail.rmaNumber}` : "Kiểm định"}
        open={inspectOpen}
        onCancel={() => setInspectOpen(false)}
        onOk={() => inspectForm.submit()}
        width={820}
        destroyOnClose
      >
        <Form
          form={inspectForm}
          layout="vertical"
          onFinish={async (values: {
            items: { itemId: string; goodQty: number; damagedQty: number; restockLocationId?: string }[];
          }) => {
            if (!detail) return;
            try {
              await inspectReturn(detail.id, values.items);
              message.success("Đã hoàn tất QC");
              setInspectOpen(false);
              void load(page, status);
            } catch (error) {
              message.error(extractError(error, "Không hoàn tất được QC"));
            }
          }}
        >
          <Form.List name="items">
            {(fields) => (
              <div className="space-y-4">
                {fields.map((field, index) => {
                  const item = detail?.items[index];
                  return (
                    <div key={field.key} className="border border-[var(--border)] p-3">
                      <p className="m-0 mb-2 font-mono">
                        {item?.sku} · hoàn {item?.returnedQty}
                      </p>
                      <Form.Item name={[field.name, "itemId"]} hidden>
                        <Input />
                      </Form.Item>
                      <Space wrap>
                        <Form.Item name={[field.name, "goodQty"]} label="Hàng tốt" rules={[{ required: true }]}>
                          <InputNumber min={0} />
                        </Form.Item>
                        <Form.Item name={[field.name, "damagedQty"]} label="Hàng hỏng" rules={[{ required: true }]}>
                          <InputNumber min={0} />
                        </Form.Item>
                        <Form.Item name={[field.name, "restockLocationId"]} label="Kệ STORAGE">
                          <Select
                            allowClear
                            style={{ minWidth: 220 }}
                            options={storageLocations.map((location) => ({
                              value: location.id,
                              label: location.code,
                            }))}
                          />
                        </Form.Item>
                      </Space>
                    </div>
                  );
                })}
              </div>
            )}
          </Form.List>
        </Form>
      </Modal>

      <Modal title={detail?.rmaNumber} open={Boolean(detail) && !inspectOpen} onCancel={() => setDetail(null)} footer={null} width={720}>
        {detail && (
          <Table
            rowKey="id"
            pagination={false}
            size="small"
            dataSource={detail.items}
            columns={[
              { title: "SKU", dataIndex: "sku", render: (v: string) => <span className="font-mono">{v}</span> },
              { title: "Hoàn", dataIndex: "returnedQty" },
              { title: "Tốt", dataIndex: "goodQty" },
              { title: "Hỏng", dataIndex: "damagedQty" },
              { title: "Xử lý", dataIndex: "disposition" },
            ]}
          />
        )}
      </Modal>
    </section>
  );
}
