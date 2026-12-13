import { Button, DatePicker, Select, Table, message } from "antd";
import type { TimeRangePickerProps } from "antd";
import { useEffect, useState } from "react";
import { downloadReport } from "../../api/dashboard";
import { listStockMovements } from "../../api/inventory";
import { extractError } from "../../api/http";
import { FilterBar } from "../../components/FilterBar";
import { PageHeader } from "../../components/PageHeader";
import { StatusTag } from "../../components/StatusTag";
import { WarehouseEmpty } from "../../components/WarehouseEmpty";
import { useAuthStore } from "../../store/auth-store";
import type { MovementType, StockMovement } from "../../types/api";

const movementTypes: MovementType[] = [
  "INBOUND_RECEIVE",
  "PUTAWAY",
  "TRANSFER",
  "PICK",
  "SHIP",
  "RETURN",
  "ADJUSTMENT",
];

export function InventoryMovementsPage() {
  const warehouseId = useAuthStore((state) => state.selectedWarehouseId);
  const [rows, setRows] = useState<StockMovement[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [movementType, setMovementType] = useState<MovementType | undefined>();
  const [range, setRange] = useState<TimeRangePickerProps["value"]>();
  const [loading, setLoading] = useState(false);

  async function load(nextPage = page, nextType = movementType, nextRange = range) {
    if (!warehouseId) return;
    setLoading(true);
    try {
      const data = await listStockMovements({
        movementType: nextType,
        fromDate: nextRange?.[0]?.startOf("day").toISOString(),
        toDate: nextRange?.[1]?.endOf("day").toISOString(),
        page: nextPage - 1,
        size: 15,
      });
      setRows(data.items);
      setTotal(data.totalElements);
    } catch (error) {
      message.error(extractError(error, "Không tải được sổ cái"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    void load(1, movementType, range);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseId]);

  if (!warehouseId) {
    return <WarehouseEmpty action="xem sổ cái biến động" />;
  }

  return (
    <section>
      <PageHeader
        title="Sổ cái biến động"
        description="Sổ cái bất biến, mới nhất trước, theo kho đang chọn."
      />
      <FilterBar
        extra={
          <>
            <Button
              onClick={() => {
                const from = range?.[0]?.startOf("day").toISOString() ?? "";
                const to = range?.[1]?.endOf("day").toISOString() ?? "";
                const query = new URLSearchParams({ format: "xlsx" });
                if (from) query.set("fromDate", from);
                if (to) query.set("toDate", to);
                void downloadReport(`/reports/stock-movements/export?${query}`, "stock-movements.xlsx").catch((error) =>
                  message.error(extractError(error, "Không xuất Excel")),
                );
              }}
            >
              Xuất Excel
            </Button>
            <Button
              onClick={() => {
                const from = range?.[0]?.startOf("day").toISOString() ?? "";
                const to = range?.[1]?.endOf("day").toISOString() ?? "";
                const query = new URLSearchParams({ format: "csv" });
                if (from) query.set("fromDate", from);
                if (to) query.set("toDate", to);
                void downloadReport(`/reports/stock-movements/export?${query}`, "stock-movements.csv").catch((error) =>
                  message.error(extractError(error, "Không xuất CSV")),
                );
              }}
            >
              Xuất CSV
            </Button>
          </>
        }
      >
        <Select
          allowClear
          placeholder="Loại giao dịch"
          style={{ width: 220 }}
          value={movementType}
          onChange={(value) => {
            setMovementType(value);
            setPage(1);
            void load(1, value, range);
          }}
          options={movementTypes.map((value) => ({ value, label: value }))}
        />
        <DatePicker.RangePicker
          value={range}
          onChange={(value) => {
            setRange(value ?? undefined);
            setPage(1);
            void load(1, movementType, value ?? undefined);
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
          pageSize: 15,
          onChange: (next) => {
            setPage(next);
            void load(next, movementType, range);
          },
        }}
        columns={[
          {
            title: "Thời điểm",
            dataIndex: "createdAt",
            render: (value: string) => <span className="font-mono text-xs">{value.replace("T", " ").slice(0, 19)}</span>,
          },
          {
            title: "Loại",
            dataIndex: "movementType",
            render: (value: MovementType) => <StatusTag status={value} />,
          },
          { title: "SKU", dataIndex: "sku", render: (v: string) => <span className="font-mono">{v}</span> },
          { title: "Tên", dataIndex: "productName" },
          { title: "Lô", dataIndex: "batchNumber", render: (v?: string) => v ?? "—" },
          {
            title: "Từ → Đến",
            render: (_, record) => (
              <span className="font-mono">
                {record.fromLocationCode ?? "—"} → {record.toLocationCode ?? "—"}
              </span>
            ),
          },
          { title: "SL", dataIndex: "quantity" },
          { title: "Tham chiếu", dataIndex: "referenceType" },
        ]}
      />
    </section>
  );
}
