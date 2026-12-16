import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./layout/AppLayout";
import { ProtectedRoute } from "./layout/ProtectedRoute";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { WarehousesPage } from "./pages/WarehousesPage";
import { ZonesLocationsPage } from "./pages/ZonesLocationsPage";
import { ProductsPage } from "./pages/ProductsPage";
import { PurchaseOrdersPage } from "./pages/inbound/PurchaseOrdersPage";
import { ReceivingPage } from "./pages/inbound/ReceivingPage";
import { PutawayPage } from "./pages/inbound/PutawayPage";
import { InventoryStocksPage } from "./pages/inventory/InventoryStocksPage";
import { InventoryMovementsPage } from "./pages/inventory/InventoryMovementsPage";
import { InventoryTransfersPage } from "./pages/inventory/InventoryTransfersPage";
import { InventoryAlertsPage } from "./pages/inventory/InventoryAlertsPage";
import { SalesOrdersPage } from "./pages/outbound/SalesOrdersPage";
import { PickingPage } from "./pages/outbound/PickingPage";
import { PackingPage } from "./pages/outbound/PackingPage";
import { ShippingPage } from "./pages/outbound/ShippingPage";
import { ReturnsPage } from "./pages/returns/ReturnsPage";
import { CycleCountsPage } from "./pages/audit/CycleCountsPage";
import { ResiliencePage } from "./pages/system/ResiliencePage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/warehouses" element={<WarehousesPage />} />
            <Route path="/zones-locations" element={<ZonesLocationsPage />} />
            <Route path="/products" element={<ProductsPage />} />
            <Route path="/inbound/purchase-orders" element={<PurchaseOrdersPage />} />
            <Route path="/inbound/receiving" element={<ReceivingPage />} />
            <Route path="/inbound/putaway" element={<PutawayPage />} />
            <Route path="/inventory/stocks" element={<InventoryStocksPage />} />
            <Route path="/inventory/movements" element={<InventoryMovementsPage />} />
            <Route path="/inventory/transfers" element={<InventoryTransfersPage />} />
            <Route path="/inventory/alerts" element={<InventoryAlertsPage />} />
            <Route path="/outbound/sales-orders" element={<SalesOrdersPage />} />
            <Route path="/outbound/picking" element={<PickingPage />} />
            <Route path="/outbound/packing" element={<PackingPage />} />
            <Route path="/outbound/shipping" element={<ShippingPage />} />
            <Route path="/returns" element={<ReturnsPage />} />
            <Route path="/cycle-counts" element={<CycleCountsPage />} />
            <Route path="/system/resilience" element={<ResiliencePage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
