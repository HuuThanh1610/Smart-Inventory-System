export type RouteMeta = {
  title: string;
  group: string;
};

export const routeMeta: Record<string, RouteMeta> = {
  "/": { title: "Dashboard", group: "Tổng quan" },
  "/warehouses": { title: "Kho hàng", group: "Hệ thống" },
  "/zones-locations": { title: "Zone & vị trí", group: "Kho & Tồn kho" },
  "/products": { title: "Sản phẩm", group: "Hệ thống" },
  "/inbound/purchase-orders": { title: "Đơn nhập hàng", group: "Nhập hàng" },
  "/inbound/receiving": { title: "Nhận hàng / GRN", group: "Nhập hàng" },
  "/inbound/putaway": { title: "Put-away", group: "Nhập hàng" },
  "/inventory/stocks": { title: "Tồn kho", group: "Kho & Tồn kho" },
  "/inventory/movements": { title: "Sổ cái", group: "Kho & Tồn kho" },
  "/inventory/transfers": { title: "Chuyển kho", group: "Kho & Tồn kho" },
  "/inventory/alerts": { title: "Cảnh báo", group: "Kho & Tồn kho" },
  "/outbound/sales-orders": { title: "Đơn xuất hàng", group: "Xuất hàng" },
  "/outbound/picking": { title: "Lấy hàng", group: "Xuất hàng" },
  "/outbound/packing": { title: "Đóng gói", group: "Xuất hàng" },
  "/outbound/shipping": { title: "Xuất kho", group: "Xuất hàng" },
  "/returns": { title: "Hàng hoàn / RMA", group: "Hoàn & Kiểm kê" },
  "/cycle-counts": { title: "Kiểm kê kho", group: "Hoàn & Kiểm kê" },
  "/system/resilience": { title: "Giám sát hệ thống", group: "Hệ thống" },
};

export function getRouteMeta(pathname: string): RouteMeta {
  return routeMeta[pathname] ?? { title: "FastKho", group: "Tổng quan" };
}
