import { Button, Modal, Select, Space, Table, message } from "antd";
import { useEffect, useState } from "react";
import { completePickList, getPickList, listPickLists } from "../../api/outbound";
import { extractError } from "../../api/http";
import { FilterBar } from "../../components/FilterBar";
import { PageHeader } from "../../components/PageHeader";
import { StatusTag } from "../../components/StatusTag";
import { WarehouseEmpty } from "../../components/WarehouseEmpty";
import { useAuthStore } from "../../store/auth-store";
import type { PickList, PickListStatus, PickTask } from "../../types/api";

const pickStatuses: PickListStatus[] = ["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"];

function locationLabel(task: PickTask): string {
  const parts = [task.aisle, task.rack, task.shelf, task.bin].filter(Boolean);
  return parts.length > 0 ? parts.join("-") : task.fromLocationCode;
}

export function PickingPage() {
  const warehouseId = useAuthStore((state) => state.selectedWarehouseId);
  const [rows, setRows] = useState<PickList[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<PickListStatus>("PENDING");
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<PickList | null>(null);

  async function load(nextPage = page, nextStatus = status) {
    if (!warehouseId) return;
    setLoading(true);
    try {
      const data = await listPickLists({ status: nextStatus, page: nextPage - 1, size: 10 });
      setRows(data.items);
      setTotal(data.totalElements);
    } catch (error) {
      message.error(extractError(error, "Không tải được pick list"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    void load(1, status);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseId]);

  if (!warehouseId) {
    return <WarehouseEmpty action="lấy hàng" />;
  }

  return (
    <section>
      <PageHeader
        title="Lấy hàng"
        description="Lộ trình kệ aisle → rack → shelf → bin. Hoàn tất sẽ chuyển hàng allocated sang PACKING."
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
          options={pickStatuses.map((value) => ({ value, label: value }))}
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
          { title: "Số pick", dataIndex: "pickNumber", render: (v: string) => <span className="font-mono">{v}</span> },
          { title: "Đơn", dataIndex: "soNumber", render: (v: string) => <span className="font-mono">{v}</span> },
          { title: "Khách", dataIndex: "customerName" },
          {
            title: "Trạng thái",
            dataIndex: "status",
            render: (value: PickListStatus) => <StatusTag status={value} />,
          },
          {
            title: "",
            render: (_, record) => (
              <Space>
                <Button
                  size="small"
                  onClick={async () => {
                    try {
                      setDetail(await getPickList(record.id));
                    } catch (error) {
                      message.error(extractError(error, "Không tải được chi tiết pick list"));
                    }
                  }}
                >
                  Lộ trình
                </Button>
                {record.status === "PENDING" && (
                  <Button
                    size="small"
                    type="primary"
                    onClick={async () => {
                      try {
                        await completePickList(record.id);
                        message.success("Đã hoàn tất lấy hàng");
                        void load(page, status);
                      } catch (error) {
                        message.error(extractError(error, "Không hoàn tất được pick list"));
                      }
                    }}
                  >
                    Hoàn tất lấy hàng
                  </Button>
                )}
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title={detail ? `${detail.pickNumber} · ${detail.soNumber}` : "Lộ trình"}
        open={Boolean(detail)}
        onCancel={() => setDetail(null)}
        footer={null}
        width={880}
      >
        {detail && (
          <Table
            rowKey="id"
            pagination={false}
            size="small"
            dataSource={detail.tasks}
            columns={[
              {
                title: "Vị trí kệ",
                render: (_, task) => <span className="font-mono">{locationLabel(task)}</span>,
              },
              { title: "SKU", dataIndex: "sku", render: (v: string) => <span className="font-mono">{v}</span> },
              {
                title: "Lô / HSD",
                render: (_, task) =>
                  task.batchNumber ? `${task.batchNumber}${task.expiryDate ? ` · ${task.expiryDate}` : ""}` : "—",
              },
              { title: "SL", dataIndex: "requiredQty" },
              { title: "Đích", dataIndex: "toLocationCode", render: (v?: string) => v ?? "PACKING" },
            ]}
          />
        )}
      </Modal>
    </section>
  );
}
