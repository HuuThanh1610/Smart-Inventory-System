import { ShopOutlined } from "@ant-design/icons";
import { Select } from "antd";
import { useAuthStore } from "../store/auth-store";

export function WarehouseSwitcher() {
  const user = useAuthStore((state) => state.user);
  const selectedWarehouseId = useAuthStore((state) => state.selectedWarehouseId);
  const setSelectedWarehouseId = useAuthStore((state) => state.setSelectedWarehouseId);
  const selected = user?.warehouses.find((warehouse) => warehouse.id === selectedWarehouseId);

  const options = (user?.warehouses ?? []).map((warehouse) => ({
    value: warehouse.id,
    label: `${warehouse.code} · ${warehouse.name}`,
  }));

  return (
    <div className="warehouse-switcher">
      <span className="warehouse-switcher__icon" aria-hidden>
        <ShopOutlined />
      </span>
      <span className="warehouse-switcher__dot" title={selected ? "Kho đang chọn" : "Chưa chọn kho"} />
      <Select
        aria-label="Kho đang làm việc"
        variant="borderless"
        value={selectedWarehouseId ?? undefined}
        onChange={setSelectedWarehouseId}
        options={options}
        placeholder="Chọn kho"
        popupMatchSelectWidth={280}
        style={{ flex: 1, minWidth: 0 }}
        notFoundContent="Không có kho được gán"
      />
    </div>
  );
}
