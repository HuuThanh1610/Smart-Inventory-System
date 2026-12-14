import {
  AppstoreOutlined,
  AuditOutlined,
  DashboardOutlined,
  ExportOutlined,
  InboxOutlined,
  ImportOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  ShopOutlined,
  StockOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import { Avatar, Button, Layout, Menu, Tooltip } from "antd";
import type { MenuProps } from "antd";
import { useMemo, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { FastKhoLogo } from "../components/FastKhoLogo";
import { StatusTag } from "../components/StatusTag";
import { useAuthStore } from "../store/auth-store";
import { WarehouseSwitcher } from "./WarehouseSwitcher";
import { getRouteMeta } from "./route-meta";

const { Header, Sider, Content } = Layout;

function menuItems(role?: string): MenuProps["items"] {
  const systemChildren: NonNullable<MenuProps["items"]> = [
    { key: "/warehouses", icon: <ShopOutlined />, label: "Kho hàng" },
    { key: "/products", icon: <AppstoreOutlined />, label: "Sản phẩm" },
  ];
  if (role === "SUPER_ADMIN") {
    systemChildren.push({
      key: "/system/resilience",
      icon: <ThunderboltOutlined />,
      label: "Giám sát hệ thống",
    });
  }
  return [
    {
      type: "group",
      label: "Tổng quan",
      children: [{ key: "/", icon: <DashboardOutlined />, label: "Dashboard" }],
    },
    {
      type: "group",
      label: "Nhập hàng",
      children: [
        { key: "/inbound/purchase-orders", icon: <ImportOutlined />, label: "Đơn nhập hàng" },
        { key: "/inbound/receiving", icon: <InboxOutlined />, label: "Nhận hàng / GRN" },
        { key: "/inbound/putaway", icon: <InboxOutlined />, label: "Put-away" },
      ],
    },
    {
      type: "group",
      label: "Kho & Tồn kho",
      children: [
        { key: "/inventory/stocks", icon: <StockOutlined />, label: "Tồn kho" },
        { key: "/inventory/movements", icon: <StockOutlined />, label: "Sổ cái" },
        { key: "/inventory/transfers", icon: <StockOutlined />, label: "Chuyển kho" },
        { key: "/inventory/alerts", icon: <StockOutlined />, label: "Cảnh báo" },
        { key: "/zones-locations", icon: <InboxOutlined />, label: "Zone & vị trí" },
      ],
    },
    {
      type: "group",
      label: "Xuất hàng",
      children: [
        { key: "/outbound/sales-orders", icon: <ExportOutlined />, label: "Đơn xuất hàng" },
        { key: "/outbound/picking", icon: <ExportOutlined />, label: "Lấy hàng" },
        { key: "/outbound/packing", icon: <ExportOutlined />, label: "Đóng gói" },
        { key: "/outbound/shipping", icon: <ExportOutlined />, label: "Xuất kho" },
      ],
    },
    {
      type: "group",
      label: "Hoàn & Kiểm kê",
      children: [
        { key: "/returns", icon: <AuditOutlined />, label: "Hàng hoàn / RMA" },
        { key: "/cycle-counts", icon: <AuditOutlined />, label: "Kiểm kê kho" },
      ],
    },
    {
      type: "group",
      label: "Hệ thống",
      children: systemChildren,
    },
  ];
}

const roleLabel: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  WAREHOUSE_MANAGER: "Manager",
  WAREHOUSE_STAFF: "Staff",
};

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((state) => state.user);
  const clear = useAuthStore((state) => state.clear);
  const [collapsed, setCollapsed] = useState(false);
  const meta = useMemo(() => getRouteMeta(location.pathname), [location.pathname]);
  const items = useMemo(() => menuItems(user?.role), [user?.role]);
  const initials = (user?.fullName ?? "FK")
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <Layout className="app-shell">
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        trigger={null}
        width={248}
        collapsedWidth={72}
        className="app-sider"
        style={{ position: "sticky", top: 0, height: "100vh" }}
      >
        <div className="app-sider__brand">
          <FastKhoLogo compact={collapsed} />
        </div>
        <Menu
          className="app-menu"
          mode="inline"
          selectedKeys={[location.pathname]}
          items={items}
          inlineCollapsed={collapsed}
          onClick={({ key }) => {
            if (key.startsWith("/")) {
              navigate(key);
            }
          }}
        />
      </Sider>
      <Layout>
        <Header className="app-topbar">
          <div className="flex min-w-0 items-center gap-3">
            <Tooltip title={collapsed ? "Mở menu" : "Thu gọn menu"}>
              <Button
                type="text"
                aria-label={collapsed ? "Mở sidebar" : "Thu gọn sidebar"}
                icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                onClick={() => setCollapsed((value) => !value)}
              />
            </Tooltip>
            <div className="app-topbar__crumb">
              <p className="app-topbar__crumb-group">{meta.group}</p>
              <p className="app-topbar__crumb-title">{meta.title}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <WarehouseSwitcher />
            <div className="user-chip">
              <div className="user-chip__meta">
                <p className="user-chip__name">{user?.fullName}</p>
                <p className="user-chip__role">
                  <StatusTag status={user?.role ?? "WAREHOUSE_STAFF"} label={roleLabel[user?.role ?? ""] ?? user?.role} />
                </p>
              </div>
              <Avatar style={{ background: "#2563EB", color: "#fff", fontWeight: 700 }}>{initials}</Avatar>
              <Button
                icon={<LogoutOutlined />}
                onClick={() => {
                  clear();
                  navigate("/login");
                }}
              >
                Đăng xuất
              </Button>
            </div>
          </div>
        </Header>
        <Content className="app-content">
          <div className="app-content__inner">
            <Outlet />
          </div>
        </Content>
      </Layout>
    </Layout>
  );
}
