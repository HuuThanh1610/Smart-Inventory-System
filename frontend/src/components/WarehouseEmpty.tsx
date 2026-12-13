import { EmptyState } from "./EmptyState";

export function WarehouseEmpty({ action = "tiếp tục" }: { action?: string }) {
  return (
    <EmptyState
      title="Chưa chọn kho"
      description={`Chọn kho trên thanh trên cùng trước khi ${action}.`}
    />
  );
}
