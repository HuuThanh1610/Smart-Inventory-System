import { Button, DatePicker, Form, Input, InputNumber, Modal, Select, Space, Table, message } from "antd";
import { useEffect, useState } from "react";
import { cancelPurchaseOrder, confirmPurchaseOrder, createPurchaseOrder, getPurchaseOrder, listPurchaseOrders } from "../../api/inbound";
import { listProducts } from "../../api/products";
import { extractError } from "../../api/http";
import { FilterBar } from "../../components/FilterBar";
import { PageHeader } from "../../components/PageHeader";
import { StatusTag } from "../../components/StatusTag";
import { WarehouseEmpty } from "../../components/WarehouseEmpty";
import { useAuthStore } from "../../store/auth-store";
import type { Product, PurchaseOrder, PurchaseOrderStatus } from "../../types/api";

const poStatuses: PurchaseOrderStatus[] = ["DRAFT", "CONFIRMED", "PARTIALLY_RECEIVED", "RECEIVED", "CANCELLED"];

export function PurchaseOrdersPage() {
  const warehouseId = useAuthStore((state) => state.selectedWarehouseId);
  const role = useAuthStore((state) => state.user?.role);
  const canEdit = role === "SUPER_ADMIN" || role === "WAREHOUSE_MANAGER";
  const [rows, setRows] = useState<PurchaseOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<PurchaseOrderStatus | undefined>();
  const [loading, setLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [detail, setDetail] = useState<PurchaseOrder | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [form] = Form.useForm();

  async function load(nextPage = page, nextStatus = status) {
    if (!warehouseId) return;
    setLoading(true);
    try {
      const data = await listPurchaseOrders({ status: nextStatus, page: nextPage - 1, size: 10 });
      setRows(data.items);
      setTotal(data.totalElements);
    } catch (error) {
      message.error(extractError(error, "Không tải được phiếu PO"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(1, status);
    void listProducts({ size: 100 }).then((data) => setProducts(data.items)).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseId]);

  if (!warehouseId) {
    return <WarehouseEmpty action="tạo phiếu nhập" />;
  }

  return (
    <section>
      <PageHeader
        title="Đơn nhập hàng"
        description="Tạo PO ở trạng thái DRAFT, confirm trước khi nhận hàng. Dữ liệu theo kho đang chọn."
        extra={
          canEdit ? (
            <Button
              type="primary"
              onClick={() => {
                form.resetFields();
                form.setFieldsValue({ items: [{ productId: undefined, orderedQty: 1 }] });
                setCreateOpen(true);
              }}
            >
              Tạo PO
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
          options={poStatuses.map((value) => ({ value, label: value }))}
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
          { title: "Số PO", dataIndex: "poNumber", render: (v: string) => <span className="font-mono">{v}</span> },
          { title: "Nhà cung cấp", dataIndex: "supplierName" },
          { title: "Ngày dự kiến", dataIndex: "expectedDate" },
          {
            title: "Trạng thái",
            dataIndex: "status",
            render: (value: PurchaseOrderStatus) => <StatusTag status={value} />,
          },
          {
            title: "",
            render: (_, record) => (
              <Space>
                <Button
                  size="small"
                  onClick={async () => {
                    try {
                      setDetail(await getPurchaseOrder(record.id));
                    } catch (error) {
                      message.error(extractError(error, "Không tải được chi tiết PO"));
                    }
                  }}
                >
                  Chi tiết
                </Button>
                {canEdit && record.status === "DRAFT" && (
                  <Button
                    size="small"
                    type="primary"
                    onClick={async () => {
                      try {
                        await confirmPurchaseOrder(record.id);
                        message.success("Đã confirm PO");
                        void load(page, status);
                      } catch (error) {
                        message.error(extractError(error, "Không confirm được PO"));
                      }
                    }}
                  >
                    Confirm
                  </Button>
                )}
                {canEdit && (record.status === "DRAFT" || record.status === "CONFIRMED") && (
                  <Button
                    size="small"
                    danger
                    onClick={async () => {
                      try {
                        await cancelPurchaseOrder(record.id);
                        message.success("Đã hủy PO");
                        void load(page, status);
                      } catch (error) {
                        message.error(extractError(error, "Không hủy được PO"));
                      }
                    }}
                  >
                    Cancel
                  </Button>
                )}
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title="Tạo purchase order"
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={() => form.submit()}
        width={720}
        destroyOnClose
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={async (values: {
            supplierName: string;
            expectedDate?: { format: (v: string) => string };
            note?: string;
            items: { productId: string; orderedQty: number }[];
          }) => {
            try {
              await createPurchaseOrder({
                supplierName: values.supplierName,
                expectedDate: values.expectedDate ? values.expectedDate.format("YYYY-MM-DD") : undefined,
                note: values.note,
                items: values.items,
              });
              message.success("Đã tạo PO");
              setCreateOpen(false);
              void load(1, status);
            } catch (error) {
              message.error(extractError(error, "Không tạo được PO"));
            }
          }}
        >
          <Form.Item name="supplierName" label="Nhà cung cấp" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="expectedDate" label="Ngày dự kiến">
            <DatePicker className="w-full" />
          </Form.Item>
          <Form.Item name="note" label="Ghi chú">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.List name="items">
            {(fields, { add, remove }) => (
              <div className="space-y-3">
                {fields.map((field) => (
                  <Space key={field.key} align="baseline" className="w-full">
                    <Form.Item
                      {...field}
                      name={[field.name, "productId"]}
                      rules={[{ required: true, message: "Chọn SKU" }]}
                    >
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
                    <Form.Item
                      {...field}
                      name={[field.name, "orderedQty"]}
                      rules={[{ required: true, message: "Nhập số lượng" }]}
                    >
                      <InputNumber min={0.001} placeholder="SL" />
                    </Form.Item>
                    {fields.length > 1 && (
                      <Button type="link" danger onClick={() => remove(field.name)}>
                        Xóa
                      </Button>
                    )}
                  </Space>
                ))}
                <Button onClick={() => add({ orderedQty: 1 })}>Thêm dòng</Button>
              </div>
            )}
          </Form.List>
        </Form>
      </Modal>

      <Modal title={detail?.poNumber} open={Boolean(detail)} onCancel={() => setDetail(null)} footer={null} width={720}>
        {detail && (
          <div className="space-y-3">
            <p className="m-0">
              NCC: <strong>{detail.supplierName}</strong> · <StatusTag status={detail.status} />
            </p>
            <Table
              rowKey="id"
              pagination={false}
              dataSource={detail.items}
              size="small"
              columns={[
                { title: "SKU", dataIndex: "sku", render: (v: string) => <span className="font-mono">{v}</span> },
                { title: "Tên", dataIndex: "productName" },
                { title: "Tracking", dataIndex: "trackingType" },
                { title: "Đặt", dataIndex: "orderedQty" },
                { title: "Đã nhận", dataIndex: "receivedQty" },
                { title: "Còn lại", dataIndex: "remainingQty" },
              ]}
            />
          </div>
        )}
      </Modal>
    </section>
  );
}
