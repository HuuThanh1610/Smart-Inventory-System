import { Button, Form, Input, InputNumber, Modal, Select, Space, Table, message } from "antd";
import { useEffect, useState } from "react";
import { createProduct, deleteProduct, listProducts, updateProduct } from "../api/products";
import { extractError } from "../api/http";
import { FilterBar } from "../components/FilterBar";
import { PageHeader } from "../components/PageHeader";
import { StatusTag } from "../components/StatusTag";
import { useAuthStore } from "../store/auth-store";
import type { Product, TrackingType } from "../types/api";

export function ProductsPage() {
  const role = useAuthStore((state) => state.user?.role);
  const warehouseId = useAuthStore((state) => state.selectedWarehouseId);
  const canEdit = role === "SUPER_ADMIN" || role === "WAREHOUSE_MANAGER";
  const canDelete = role === "SUPER_ADMIN";
  const [rows, setRows] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState("");
  const [trackingType, setTrackingType] = useState<TrackingType | undefined>();
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form] = Form.useForm();

  async function load(nextPage = page, nextKeyword = keyword, nextTracking = trackingType) {
    setLoading(true);
    try {
      const data = await listProducts({
        keyword: nextKeyword || undefined,
        trackingType: nextTracking,
        page: nextPage - 1,
        size: 10,
      });
      setRows(data.items);
      setTotal(data.totalElements);
    } catch (error) {
      message.error(extractError(error, "Không tải được sản phẩm"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    void load(1, keyword, trackingType);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseId]);

  return (
    <section>
      <PageHeader
        title="Sản phẩm"
        description="Master data SKU / barcode / tracking. Tìm theo SKU hoặc tên."
        extra={
          canEdit ? (
            <Button
              type="primary"
              onClick={() => {
                setEditing(null);
                form.resetFields();
                form.setFieldsValue({ trackingType: "NONE", unitOfMeasure: "PCS", status: "ACTIVE", minStockLevel: 0 });
                setOpen(true);
              }}
            >
              Thêm sản phẩm
            </Button>
          ) : null
        }
      />
      <FilterBar>
        <Input.Search
          allowClear
          placeholder="SKU, barcode hoặc tên"
          onSearch={(value) => {
            setKeyword(value);
            setPage(1);
            void load(1, value, trackingType);
          }}
        />
        <Select
          allowClear
          placeholder="Tracking type"
          style={{ width: 180 }}
          options={[
            { value: "NONE", label: "NONE" },
            { value: "BATCH", label: "BATCH" },
            { value: "SERIAL", label: "SERIAL" },
          ]}
          onChange={(value) => {
            setTrackingType(value);
            setPage(1);
            void load(1, keyword, value);
          }}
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
            void load(next, keyword, trackingType);
          },
        }}
        columns={[
          { title: "SKU", dataIndex: "sku", render: (v: string) => <span className="font-mono">{v}</span> },
          { title: "Barcode", dataIndex: "barcode", render: (v: string) => <span className="font-mono">{v}</span> },
          { title: "Tên", dataIndex: "name" },
          { title: "UOM", dataIndex: "unitOfMeasure" },
          { title: "Tracking", dataIndex: "trackingType" },
          { title: "Min", dataIndex: "minStockLevel" },
          {
            title: "Status",
            dataIndex: "status",
            render: (status: string) => <StatusTag status={status} />,
          },
          {
            title: "",
            render: (_, record) => (
              <Space>
                {canEdit && (
                  <Button
                    size="small"
                    onClick={() => {
                      setEditing(record);
                      form.setFieldsValue(record);
                      setOpen(true);
                    }}
                  >
                    Sửa
                  </Button>
                )}
                {canDelete && (
                  <Button
                    size="small"
                    danger
                    onClick={async () => {
                      try {
                        await deleteProduct(record.id);
                        message.success("Đã xóa sản phẩm");
                        void load(page, keyword, trackingType);
                      } catch (error) {
                        message.error(extractError(error, "Không xóa được sản phẩm"));
                      }
                    }}
                  >
                    Xóa
                  </Button>
                )}
              </Space>
            ),
          },
        ]}
      />
      <Modal
        title={editing ? "Sửa sản phẩm" : "Thêm sản phẩm"}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={() => form.submit()}
        destroyOnClose
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={async (values) => {
            try {
              if (editing) {
                await updateProduct(editing.id, values);
                message.success("Đã cập nhật sản phẩm");
              } else {
                await createProduct(values);
                message.success("Đã tạo sản phẩm");
              }
              setOpen(false);
              void load(page, keyword, trackingType);
            } catch (error) {
              message.error(extractError(error, "Không lưu được sản phẩm"));
            }
          }}
        >
          <Form.Item name="sku" label="SKU" rules={[{ required: true }]}>
            <Input className="font-mono" />
          </Form.Item>
          <Form.Item name="barcode" label="Barcode" rules={[{ required: true }]}>
            <Input className="font-mono" />
          </Form.Item>
          <Form.Item name="name" label="Tên" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item name="unitOfMeasure" label="Đơn vị" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="trackingType" label="Tracking" rules={[{ required: true }]}>
            <Select
              options={[
                { value: "NONE", label: "NONE" },
                { value: "BATCH", label: "BATCH" },
                { value: "SERIAL", label: "SERIAL" },
              ]}
            />
          </Form.Item>
          <Form.Item name="minStockLevel" label="Min stock">
            <InputNumber min={0} className="w-full" />
          </Form.Item>
          <Form.Item name="status" label="Trạng thái" rules={[{ required: true }]}>
            <Select options={[{ value: "ACTIVE" }, { value: "INACTIVE" }]} />
          </Form.Item>
        </Form>
      </Modal>
    </section>
  );
}
