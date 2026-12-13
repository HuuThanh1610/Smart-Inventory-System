import { Button, Form, Input, InputNumber, Modal, Select, Space, Table, message } from "antd";
import { useEffect, useState } from "react";
import { cancelSalesOrder, confirmSalesOrder, createSalesOrder, getSalesOrder, listSalesOrders } from "../../api/outbound";
import { listProducts } from "../../api/products";
import { extractError } from "../../api/http";
import { FilterBar } from "../../components/FilterBar";
import { PageHeader } from "../../components/PageHeader";
import { StatusTag } from "../../components/StatusTag";
import { WarehouseEmpty } from "../../components/WarehouseEmpty";
import { useAuthStore } from "../../store/auth-store";
import type { Product, SalesChannel, SalesOrder, SalesOrderStatus } from "../../types/api";

const soStatuses: SalesOrderStatus[] = ["DRAFT", "ALLOCATED", "PICKING", "PICKED", "PACKED", "SHIPPED", "CANCELLED"];
const channels: SalesChannel[] = ["MANUAL", "SHOPEE", "TIKTOK", "LAZADA", "FACEBOOK"];

export function SalesOrdersPage() {
  const warehouseId = useAuthStore((state) => state.selectedWarehouseId);
  const role = useAuthStore((state) => state.user?.role);
  const canEdit = role === "SUPER_ADMIN" || role === "WAREHOUSE_MANAGER";
  const [rows, setRows] = useState<SalesOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<SalesOrderStatus | undefined>();
  const [channel, setChannel] = useState<SalesChannel | undefined>();
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [detail, setDetail] = useState<SalesOrder | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [form] = Form.useForm();

  async function load(nextPage = page, nextStatus = status, nextChannel = channel, nextKeyword = keyword) {
    if (!warehouseId) return;
    setLoading(true);
    try {
      const data = await listSalesOrders({
        status: nextStatus,
        channel: nextChannel,
        keyword: nextKeyword || undefined,
        page: nextPage - 1,
        size: 10,
      });
      setRows(data.items);
      setTotal(data.totalElements);
    } catch (error) {
      message.error(extractError(error, "Không tải được đơn xuất"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    void load(1, status, channel, keyword);
    void listProducts({ size: 100 })
      .then((data) => setProducts(data.items))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseId]);

  if (!warehouseId) {
    return <WarehouseEmpty action="tạo đơn xuất" />;
  }

  return (
    <section>
      <PageHeader
        title="Đơn xuất hàng"
        description="Tạo đơn DRAFT, xác nhận để giữ hàng FEFO/FIFO theo kho đang chọn."
        extra={
          canEdit ? (
            <Button
              type="primary"
              onClick={() => {
                form.resetFields();
                form.setFieldsValue({
                  channel: "MANUAL",
                  items: [{ productId: undefined, orderedQty: 1 }],
                });
                setCreateOpen(true);
              }}
            >
              Tạo đơn xuất
            </Button>
          ) : null
        }
      />
      <FilterBar>
        <Input.Search
          allowClear
          placeholder="Số SO / tên khách"
          style={{ width: 240 }}
          onSearch={(value) => {
            setKeyword(value);
            setPage(1);
            void load(1, status, channel, value);
          }}
        />
        <Select
          allowClear
          placeholder="Kênh bán"
          style={{ width: 160 }}
          value={channel}
          onChange={(value) => {
            setChannel(value);
            setPage(1);
            void load(1, status, value, keyword);
          }}
          options={channels.map((value) => ({ value, label: value }))}
        />
        <Select
          allowClear
          placeholder="Trạng thái"
          style={{ width: 180 }}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
            void load(1, value, channel, keyword);
          }}
          options={soStatuses.map((value) => ({ value, label: value }))}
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
            void load(next, status, channel, keyword);
          },
        }}
        columns={[
          { title: "Số SO", dataIndex: "soNumber", render: (v: string) => <span className="font-mono">{v}</span> },
          {
            title: "Kênh",
            dataIndex: "channel",
            render: (value: SalesChannel) => <StatusTag status={value} />,
          },
          { title: "Khách", dataIndex: "customerName" },
          { title: "SĐT", dataIndex: "customerPhone" },
          {
            title: "Trạng thái",
            dataIndex: "status",
            render: (value: SalesOrderStatus) => <StatusTag status={value} />,
          },
          {
            title: "",
            render: (_, record) => (
              <Space>
                <Button
                  size="small"
                  onClick={async () => {
                    try {
                      setDetail(await getSalesOrder(record.id));
                    } catch (error) {
                      message.error(extractError(error, "Không tải được chi tiết đơn"));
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
                        await confirmSalesOrder(record.id);
                        message.success("Đã giữ hàng và tạo pick list");
                        void load(page, status, channel, keyword);
                      } catch (error) {
                        message.error(extractError(error, "Không xác nhận được đơn"));
                      }
                    }}
                  >
                    Xác nhận & Giữ hàng
                  </Button>
                )}
                {canEdit && (record.status === "DRAFT" || record.status === "ALLOCATED") && (
                  <Button
                    size="small"
                    danger
                    onClick={async () => {
                      try {
                        await cancelSalesOrder(record.id);
                        message.success("Đã hủy đơn");
                        void load(page, status, channel, keyword);
                      } catch (error) {
                        message.error(extractError(error, "Không hủy được đơn"));
                      }
                    }}
                  >
                    Hủy đơn
                  </Button>
                )}
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title="Tạo đơn xuất"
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
            channel: SalesChannel;
            customerName: string;
            customerPhone?: string;
            shippingAddress?: string;
            note?: string;
            items: { productId: string; orderedQty: number }[];
          }) => {
            try {
              await createSalesOrder(values);
              message.success("Đã tạo đơn xuất");
              setCreateOpen(false);
              void load(1, status, channel, keyword);
            } catch (error) {
              message.error(extractError(error, "Không tạo được đơn xuất"));
            }
          }}
        >
          <Form.Item name="channel" label="Kênh bán" rules={[{ required: true }]}>
            <Select options={channels.map((value) => ({ value, label: value }))} />
          </Form.Item>
          <Form.Item name="customerName" label="Tên khách" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="customerPhone" label="Số điện thoại">
            <Input />
          </Form.Item>
          <Form.Item name="shippingAddress" label="Địa chỉ giao">
            <Input.TextArea rows={2} />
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

      <Modal title={detail?.soNumber} open={Boolean(detail)} onCancel={() => setDetail(null)} footer={null} width={760}>
        {detail && (
          <div className="space-y-3">
            <p className="m-0">
              {detail.customerName} · <StatusTag status={detail.channel} /> <StatusTag status={detail.status} />
            </p>
            {detail.shippingAddress && <p className="m-0 text-sm text-[var(--muted)]">{detail.shippingAddress}</p>}
            <Table
              rowKey="id"
              pagination={false}
              dataSource={detail.items}
              size="small"
              columns={[
                { title: "SKU", dataIndex: "sku", render: (v: string) => <span className="font-mono">{v}</span> },
                { title: "Tên", dataIndex: "productName" },
                { title: "Đặt", dataIndex: "orderedQty" },
                { title: "Giữ", dataIndex: "allocatedQty" },
                { title: "Nhặt", dataIndex: "pickedQty" },
                { title: "Đóng", dataIndex: "packedQty" },
              ]}
            />
          </div>
        )}
      </Modal>
    </section>
  );
}
