import { Button, Drawer, Form, Input, InputNumber, Modal, Select, Space, Switch, Table, message } from "antd";
import { useEffect, useState } from "react";
import {
  approveCycleCount,
  createCycleCount,
  getCycleCount,
  listCycleCounts,
  rejectCycleCount,
  submitCycleCount,
} from "../../api/cycle-counts";
import { listZones } from "../../api/zones";
import { extractError } from "../../api/http";
import { FilterBar } from "../../components/FilterBar";
import { PageHeader } from "../../components/PageHeader";
import { StatusTag } from "../../components/StatusTag";
import { WarehouseEmpty } from "../../components/WarehouseEmpty";
import { useAuthStore } from "../../store/auth-store";
import type { CycleCountItem, CycleCountSession, CycleCountStatus, Zone } from "../../types/api";

const cycleStatuses: CycleCountStatus[] = ["OPEN", "PENDING_APPROVAL", "APPROVED", "REJECTED", "CANCELLED"];

export function CycleCountsPage() {
  const warehouseId = useAuthStore((state) => state.selectedWarehouseId);
  const role = useAuthStore((state) => state.user?.role);
  const canManage = role === "SUPER_ADMIN" || role === "WAREHOUSE_MANAGER";
  const [rows, setRows] = useState<CycleCountSession[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<CycleCountStatus | undefined>();
  const [loading, setLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [detail, setDetail] = useState<CycleCountSession | null>(null);
  const [zones, setZones] = useState<Zone[]>([]);
  const [form] = Form.useForm();
  const [countForm] = Form.useForm();

  async function load(nextPage = page, nextStatus = status) {
    if (!warehouseId) return;
    setLoading(true);
    try {
      const data = await listCycleCounts({ status: nextStatus, page: nextPage - 1, size: 10 });
      setRows(data.items);
      setTotal(data.totalElements);
    } catch (error) {
      message.error(extractError(error, "Không tải được phiên kiểm kê"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    void load(1, status);
    if (!warehouseId) return;
    void listZones(warehouseId, { size: 100 })
      .then((data) => setZones(data.items))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseId]);

  async function openDetail(id: string) {
    try {
      const full = await getCycleCount(id);
      setDetail(full);
      countForm.setFieldsValue({
        items: full.items.map((item) => ({
          itemId: item.id,
          countedQty: item.countedQty ?? item.systemQty ?? 0,
          note: item.note,
        })),
      });
    } catch (error) {
      message.error(extractError(error, "Không tải được chi tiết kiểm kê"));
    }
  }

  if (!warehouseId) {
    return <WarehouseEmpty action="kiểm kê" />;
  }

  const hideSystem = Boolean(
    detail?.blindCount && detail.status === "OPEN" && role === "WAREHOUSE_STAFF",
  );

  return (
    <section>
      <PageHeader
        title="Kiểm kê kho"
        description="Blind count ẩn tồn hệ thống với staff khi phiên còn OPEN."
        extra={
          canManage ? (
            <Button
              type="primary"
              onClick={() => {
                form.resetFields();
                form.setFieldsValue({ blindCount: true });
                setCreateOpen(true);
              }}
            >
              Tạo phiên kiểm kê
            </Button>
          ) : null
        }
      />
      <FilterBar>
        <Select
          allowClear
          placeholder="Trạng thái"
          style={{ width: 220 }}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
            void load(1, value);
          }}
          options={cycleStatuses.map((value) => ({ value, label: value }))}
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
          { title: "Số phiên", dataIndex: "sessionNumber", render: (v: string) => <span className="font-mono">{v}</span> },
          { title: "Zone", dataIndex: "zoneCode", render: (v?: string) => v ?? "Toàn kho" },
          {
            title: "Blind",
            dataIndex: "blindCount",
            render: (value: boolean) => (value ? <StatusTag status="OPEN" label="Blind" /> : "—"),
          },
          {
            title: "Trạng thái",
            dataIndex: "status",
            render: (value: CycleCountStatus) => <StatusTag status={value} />,
          },
          {
            title: "",
            render: (_, record) => (
              <Button size="small" onClick={() => void openDetail(record.id)}>
                Chi tiết
              </Button>
            ),
          },
        ]}
      />

      <Modal
        title="Tạo phiên kiểm kê"
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={() => form.submit()}
        destroyOnClose
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={async (values: { zoneId?: string; blindCount: boolean; note?: string }) => {
            try {
              const created = await createCycleCount(values);
              message.success("Đã tạo phiên kiểm kê");
              setCreateOpen(false);
              void load(1, status);
              void openDetail(created.id);
            } catch (error) {
              message.error(extractError(error, "Không tạo được phiên kiểm kê"));
            }
          }}
        >
          <Form.Item name="zoneId" label="Zone (trống = toàn kho)">
            <Select
              allowClear
              options={zones.map((zone) => ({ value: zone.id, label: `${zone.code} · ${zone.name}` }))}
            />
          </Form.Item>
          <Form.Item name="blindCount" label="Blind count" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item name="note" label="Ghi chú">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        title={detail ? `${detail.sessionNumber} · ${detail.status}` : "Phiên kiểm kê"}
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        width={880}
      >
        {detail && (
          <Form
            form={countForm}
            onFinish={async (values: { items: { itemId: string; countedQty: number; note?: string }[] }) => {
              try {
                const next = await submitCycleCount(detail.id, values.items);
                setDetail(next);
                message.success(next.status === "APPROVED" ? "Không chênh lệch, đã duyệt" : "Đã gửi chờ duyệt");
                void load(page, status);
              } catch (error) {
                message.error(extractError(error, "Không gửi được kết quả"));
              }
            }}
          >
            <Form.List name="items">
              {() => (
                <Table
                  rowKey="id"
                  pagination={false}
                  size="small"
                  dataSource={detail.items}
                  columns={[
                    { title: "Vị trí", dataIndex: "locationCode", render: (v: string) => <span className="font-mono">{v}</span> },
                    { title: "SKU", dataIndex: "sku", render: (v: string) => <span className="font-mono">{v}</span> },
                    ...(!hideSystem
                      ? [{ title: "Hệ thống", dataIndex: "systemQty" as const }]
                      : []),
                    {
                      title: "Đếm thực tế",
                      render: (_: unknown, item: CycleCountItem, index: number) =>
                        detail.status === "OPEN" ? (
                          <>
                            <Form.Item name={[index, "itemId"]} hidden initialValue={item.id}>
                              <Input />
                            </Form.Item>
                            <Form.Item name={[index, "countedQty"]} className="!mb-0" rules={[{ required: true }]}>
                              <InputNumber min={0} />
                            </Form.Item>
                          </>
                        ) : (
                          item.countedQty
                        ),
                    },
                    ...(!hideSystem
                      ? [
                          {
                            title: "Chênh lệch",
                            dataIndex: "varianceQty" as const,
                            render: (value?: number | null) => {
                              if (value == null) return "—";
                              if (value < 0) return <span className="text-[var(--danger)]">{value}</span>;
                              if (value > 0) return <span className="text-[var(--success)]">+{value}</span>;
                              return "0";
                            },
                          },
                        ]
                      : []),
                  ]}
                />
              )}
            </Form.List>
            <Space className="mt-4">
              {detail.status === "OPEN" && (
                <Button type="primary" htmlType="submit">
                  Gửi kết quả kiểm kê
                </Button>
              )}
              {detail.status === "PENDING_APPROVAL" && canManage && (
                <>
                  <Button
                    type="primary"
                    onClick={async () => {
                      try {
                        const next = await approveCycleCount(detail.id);
                        setDetail(next);
                        message.success("Đã duyệt điều chỉnh tồn");
                        void load(page, status);
                      } catch (error) {
                        message.error(extractError(error, "Không duyệt được"));
                      }
                    }}
                  >
                    Duyệt điều chỉnh
                  </Button>
                  <Button
                    danger
                    onClick={async () => {
                      try {
                        const next = await rejectCycleCount(detail.id, true);
                        setDetail(next);
                        message.success("Đã trả phiên về OPEN");
                        void load(page, status);
                      } catch (error) {
                        message.error(extractError(error, "Không từ chối được"));
                      }
                    }}
                  >
                    Từ chối / Đếm lại
                  </Button>
                </>
              )}
            </Space>
          </Form>
        )}
      </Drawer>
    </section>
  );
}
