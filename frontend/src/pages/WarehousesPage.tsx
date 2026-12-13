import { Button, Form, Input, Modal, Select, Space, Table, message } from "antd";
import { useEffect, useState } from "react";
import { createWarehouse, deleteWarehouse, listWarehouses, updateWarehouse } from "../api/warehouses";
import { extractError } from "../api/http";
import { FilterBar } from "../components/FilterBar";
import { PageHeader } from "../components/PageHeader";
import { StatusTag } from "../components/StatusTag";
import { useAuthStore } from "../store/auth-store";
import type { Warehouse, WarehouseStatus } from "../types/api";

export function WarehousesPage() {
  const role = useAuthStore((state) => state.user?.role);
  const warehouseId = useAuthStore((state) => state.selectedWarehouseId);
  const [rows, setRows] = useState<Warehouse[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<Warehouse | null>(null);
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm();
  const canCreate = role === "SUPER_ADMIN";
  const canEdit = role === "SUPER_ADMIN" || role === "WAREHOUSE_MANAGER";

  async function load(nextPage = page, nextKeyword = keyword) {
    setLoading(true);
    try {
      const data = await listWarehouses({ keyword: nextKeyword || undefined, page: nextPage - 1, size: 10 });
      setRows(data.items);
      setTotal(data.totalElements);
    } catch (error) {
      message.error(extractError(error, "Không tải được danh sách kho"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    void load(1, keyword);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseId]);

  return (
    <section>
      <PageHeader
        title="Kho hàng"
        description="SUPER_ADMIN tạo/xóa kho. Role khác chỉ thấy kho được gán."
        extra={
          canCreate ? (
            <Button
              type="primary"
              onClick={() => {
                setEditing(null);
                form.resetFields();
                form.setFieldsValue({ status: "ACTIVE" });
                setOpen(true);
              }}
            >
              Thêm kho
            </Button>
          ) : null
        }
      />
      <FilterBar>
        <Input.Search
          allowClear
          placeholder="Tìm theo mã hoặc tên"
          onSearch={(value) => {
            setKeyword(value);
            setPage(1);
            void load(1, value);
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
            void load(next, keyword);
          },
        }}
        columns={[
          { title: "Mã", dataIndex: "code", render: (value: string) => <span className="font-mono">{value}</span> },
          { title: "Tên", dataIndex: "name" },
          { title: "Địa chỉ", dataIndex: "address" },
          {
            title: "Trạng thái",
            dataIndex: "status",
            render: (status: WarehouseStatus) => <StatusTag status={status} />,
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
                {canCreate && (
                  <Button
                    size="small"
                    danger
                    onClick={async () => {
                      try {
                        await deleteWarehouse(record.id);
                        message.success("Đã xóa kho");
                        void load(page, keyword);
                      } catch (error) {
                        message.error(extractError(error, "Không xóa được kho"));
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
        title={editing ? "Sửa kho" : "Thêm kho"}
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
                await updateWarehouse(editing.id, values);
                message.success("Đã cập nhật kho");
              } else {
                await createWarehouse(values);
                message.success("Đã tạo kho");
              }
              setOpen(false);
              void load(page, keyword);
            } catch (error) {
              message.error(extractError(error, "Không lưu được kho"));
            }
          }}
        >
          <Form.Item name="code" label="Mã kho" rules={[{ required: true }]}>
            <Input className="font-mono" />
          </Form.Item>
          <Form.Item name="name" label="Tên kho" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="address" label="Địa chỉ">
            <Input />
          </Form.Item>
          <Form.Item name="status" label="Trạng thái" rules={[{ required: true }]}>
            <Select
              options={[
                { value: "ACTIVE", label: "ACTIVE" },
                { value: "INACTIVE", label: "INACTIVE" },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
    </section>
  );
}
