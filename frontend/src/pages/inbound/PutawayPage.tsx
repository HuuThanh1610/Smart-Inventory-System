import { Button, Form, Modal, Select, Table, message } from "antd";
import { useEffect, useState } from "react";
import { confirmPutaway, listPutawayTasks } from "../../api/inbound";
import { listLocations } from "../../api/locations";
import { listZones } from "../../api/zones";
import { extractError } from "../../api/http";
import { FilterBar } from "../../components/FilterBar";
import { PageHeader } from "../../components/PageHeader";
import { StatusTag } from "../../components/StatusTag";
import { WarehouseEmpty } from "../../components/WarehouseEmpty";
import { useAuthStore } from "../../store/auth-store";
import type { Location, PutawayTask, PutawayTaskStatus } from "../../types/api";

const putawayStatuses: PutawayTaskStatus[] = ["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"];

export function PutawayPage() {
  const warehouseId = useAuthStore((state) => state.selectedWarehouseId);
  const [rows, setRows] = useState<PutawayTask[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<PutawayTaskStatus>("PENDING");
  const [loading, setLoading] = useState(false);
  const [task, setTask] = useState<PutawayTask | null>(null);
  const [storageLocations, setStorageLocations] = useState<Location[]>([]);
  const [form] = Form.useForm();

  async function load(nextPage = page, nextStatus = status) {
    if (!warehouseId) return;
    setLoading(true);
    try {
      const data = await listPutawayTasks({ status: nextStatus, page: nextPage - 1, size: 10 });
      setRows(data.items);
      setTotal(data.totalElements);
    } catch (error) {
      message.error(extractError(error, "Không tải được put-away task"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(1, status);
    if (!warehouseId) return;
    void Promise.all([
      listZones(warehouseId, { type: "STORAGE", size: 100 }),
      listLocations(warehouseId, { size: 100 }),
    ]).then(([zones, locations]) => {
      const storageZoneIds = new Set(zones.items.map((zone) => zone.id));
      setStorageLocations(locations.items.filter((item) => storageZoneIds.has(item.zoneId)));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseId]);

  if (!warehouseId) {
    return <WarehouseEmpty action="cất hàng" />;
  }

  return (
    <section>
      <PageHeader
        title="Put-away"
        description="RECEIVING → STORAGE. Giữ vị trí gợi ý hoặc chọn bin STORAGE khác."
      />
      <FilterBar>
        <Select
          style={{ width: 200 }}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
            void load(1, value);
          }}
          options={putawayStatuses.map((value) => ({ value, label: value }))}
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
          { title: "SKU", dataIndex: "sku", render: (v: string) => <span className="font-mono">{v}</span> },
          { title: "Tên", dataIndex: "productName" },
          { title: "Batch", dataIndex: "batchNumber", render: (v?: string) => v ?? "—" },
          { title: "SL", dataIndex: "quantity" },
          {
            title: "Từ → Gợi ý",
            render: (_, record) => (
              <span className="font-mono">
                {record.fromLocationCode} → {record.suggestedLocationCode ?? "chưa gợi ý"}
              </span>
            ),
          },
          {
            title: "Status",
            dataIndex: "status",
            render: (value: PutawayTaskStatus) => <StatusTag status={value} />,
          },
          {
            title: "",
            render: (_, record) =>
              record.status === "PENDING" || record.status === "IN_PROGRESS" ? (
                <Button
                  size="small"
                  type="primary"
                  onClick={() => {
                    setTask(record);
                    form.setFieldsValue({
                      actualLocationId: record.suggestedLocationId,
                    });
                  }}
                >
                  Confirm Put-away
                </Button>
              ) : null,
          },
        ]}
      />
      <Modal
        title="Confirm put-away"
        open={Boolean(task)}
        onCancel={() => setTask(null)}
        onOk={() => form.submit()}
        destroyOnClose
      >
        {task && (
          <Form
            form={form}
            layout="vertical"
            onFinish={async (values: { actualLocationId?: string }) => {
              try {
                await confirmPutaway(task.id, values.actualLocationId);
                message.success("Đã cất hàng");
                setTask(null);
                void load(page, status);
              } catch (error) {
                message.error(extractError(error, "Không confirm put-away được"));
              }
            }}
          >
            <p className="mb-3 font-mono text-sm">
              {task.sku} · {task.quantity} · {task.fromLocationCode} → {task.suggestedLocationCode ?? "?"}
            </p>
            <Form.Item name="actualLocationId" label="Vị trí STORAGE">
              <Select
                options={storageLocations.map((location) => ({
                  value: location.id,
                  label: `${location.code}${location.id === task.suggestedLocationId ? " · gợi ý" : ""}`,
                }))}
              />
            </Form.Item>
          </Form>
        )}
      </Modal>
    </section>
  );
}
