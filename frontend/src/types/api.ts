export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  timestamp: string;
}

export interface PageResponse<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export type UserRole = "SUPER_ADMIN" | "WAREHOUSE_MANAGER" | "WAREHOUSE_STAFF";
export type WarehouseStatus = "ACTIVE" | "INACTIVE";
export type ZoneType = "RECEIVING" | "STORAGE" | "PACKING" | "SHIPPING" | "QUARANTINE";
export type ZoneStatus = "ACTIVE" | "INACTIVE";
export type LocationStatus = "AVAILABLE" | "FULL" | "LOCKED";
export type TrackingType = "NONE" | "BATCH" | "SERIAL";
export type ProductStatus = "ACTIVE" | "INACTIVE";

export interface WarehouseBrief {
  id: string;
  code: string;
  name: string;
  status: WarehouseStatus;
}

export interface UserSummary {
  id: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  warehouseIds: string[];
  warehouses: WarehouseBrief[];
}

export interface AuthPayload {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  user: UserSummary;
}

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  address?: string;
  status: WarehouseStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Zone {
  id: string;
  warehouseId: string;
  code: string;
  name: string;
  type: ZoneType;
  status: ZoneStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Location {
  id: string;
  warehouseId: string;
  zoneId: string;
  zoneCode: string;
  code: string;
  aisle?: string;
  rack?: string;
  shelf?: string;
  bin?: string;
  maxCapacity?: number;
  status: LocationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  description?: string;
  unitOfMeasure: string;
  trackingType: TrackingType;
  minStockLevel: number;
  status: ProductStatus;
  createdAt: string;
  updatedAt: string;
}

export type PurchaseOrderStatus =
  | "DRAFT"
  | "CONFIRMED"
  | "PARTIALLY_RECEIVED"
  | "RECEIVED"
  | "CANCELLED";
export type GoodsReceiptStatus = "COMPLETED";
export type PutawayTaskStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

export interface PurchaseOrderItem {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  trackingType: TrackingType;
  orderedQty: number;
  receivedQty: number;
  remainingQty: number;
}

export interface PurchaseOrder {
  id: string;
  warehouseId: string;
  poNumber: string;
  supplierName: string;
  expectedDate?: string;
  status: PurchaseOrderStatus;
  note?: string;
  items: PurchaseOrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface GoodsReceiptItem {
  id: string;
  purchaseOrderItemId: string;
  productId: string;
  sku: string;
  productName: string;
  batchId?: string;
  batchNumber?: string;
  expiryDate?: string;
  receivedQty: number;
}

export interface GoodsReceipt {
  id: string;
  warehouseId: string;
  purchaseOrderId: string;
  poNumber: string;
  grnNumber: string;
  receivingLocationId: string;
  receivingLocationCode: string;
  receivedBy?: string;
  receivedAt: string;
  status: GoodsReceiptStatus;
  note?: string;
  items: GoodsReceiptItem[];
}

export interface PutawayTask {
  id: string;
  warehouseId: string;
  goodsReceiptId: string;
  grnNumber: string;
  productId: string;
  sku: string;
  productName: string;
  batchId?: string;
  batchNumber?: string;
  fromLocationId: string;
  fromLocationCode: string;
  suggestedLocationId?: string;
  suggestedLocationCode?: string;
  actualLocationId?: string;
  actualLocationCode?: string;
  quantity: number;
  status: PutawayTaskStatus;
  assignedTo?: string;
  completedAt?: string;
  createdAt: string;
}

export type MovementType =
  | "INBOUND_RECEIVE"
  | "PUTAWAY"
  | "TRANSFER"
  | "PICK"
  | "SHIP"
  | "RETURN"
  | "ADJUSTMENT";

export type ReferenceType =
  | "GRN"
  | "PUTAWAY_TASK"
  | "TRANSFER"
  | "PICK_TASK"
  | "SHIPMENT"
  | "RETURN"
  | "ADJUSTMENT";

export type TransferType = "BIN_TO_BIN" | "WAREHOUSE_TO_WAREHOUSE";
export type TransferStatus = "DRAFT" | "IN_TRANSIT" | "COMPLETED" | "CANCELLED";

export interface InventoryStock {
  id: string;
  warehouseId: string;
  locationId: string;
  locationCode: string;
  zoneId: string;
  zoneCode: string;
  productId: string;
  sku: string;
  productName: string;
  batchId?: string;
  batchNumber?: string;
  expiryDate?: string;
  quantityOnHand: number;
  quantityAllocated: number;
  quantityAvailable: number;
  updatedAt: string;
}

export interface InventorySummary {
  productId: string;
  sku: string;
  productName: string;
  unitOfMeasure: string;
  totalOnHand: number;
  totalAllocated: number;
  totalAvailable: number;
  minStockLevel: number;
  lowStock: boolean;
}

export interface StockMovement {
  id: string;
  warehouseId: string;
  productId: string;
  sku: string;
  productName: string;
  batchId?: string;
  batchNumber?: string;
  fromLocationId?: string;
  fromLocationCode?: string;
  toLocationId?: string;
  toLocationCode?: string;
  quantity: number;
  movementType: MovementType;
  referenceType: ReferenceType;
  referenceId: string;
  note?: string;
  createdBy?: string;
  createdAt: string;
}

export interface LowStockItem {
  productId: string;
  sku: string;
  productName: string;
  unitOfMeasure: string;
  totalAvailable: number;
  minStockLevel: number;
}

export interface ExpiringBatch {
  batchId: string;
  batchNumber: string;
  productId: string;
  sku: string;
  productName: string;
  expiryDate: string;
  daysUntilExpiry: number;
  quantityOnHand: number;
}

export interface InventoryAlerts {
  lowStockItems: LowStockItem[];
  expiringBatches: ExpiringBatch[];
}

export interface StockTransferItem {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  batchId?: string;
  batchNumber?: string;
  fromLocationId: string;
  fromLocationCode: string;
  toLocationId?: string;
  toLocationCode?: string;
  quantity: number;
}

export interface StockTransfer {
  id: string;
  transferNumber: string;
  transferType: TransferType;
  fromWarehouseId: string;
  fromWarehouseCode: string;
  fromWarehouseName: string;
  toWarehouseId: string;
  toWarehouseCode: string;
  toWarehouseName: string;
  status: TransferStatus;
  note?: string;
  shippedBy?: string;
  shippedAt?: string;
  receivedBy?: string;
  receivedAt?: string;
  items: StockTransferItem[];
  createdAt: string;
  updatedAt: string;
}

export type SalesChannel = "MANUAL" | "SHOPEE" | "TIKTOK" | "LAZADA" | "FACEBOOK";
export type SalesOrderStatus =
  | "DRAFT"
  | "ALLOCATED"
  | "PICKING"
  | "PICKED"
  | "PACKED"
  | "SHIPPED"
  | "CANCELLED";
export type PickListStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
export type PickTaskStatus = "PENDING" | "COMPLETED";
export type PackOrderStatus = "IN_PROGRESS" | "COMPLETED";
export type ShipmentStatus = "SHIPPED";
export type Carrier = "GHN" | "GHTK" | "SPX" | "VIETTEL_POST" | "SELF";

export interface SalesOrderItem {
  id: string;
  productId: string;
  sku: string;
  barcode: string;
  productName: string;
  trackingType: TrackingType;
  orderedQty: number;
  allocatedQty: number;
  pickedQty: number;
  packedQty: number;
}

export interface PickTask {
  id: string;
  salesOrderItemId: string;
  productId: string;
  sku: string;
  productName: string;
  batchId?: string;
  batchNumber?: string;
  expiryDate?: string;
  fromLocationId: string;
  fromLocationCode: string;
  aisle?: string;
  rack?: string;
  shelf?: string;
  bin?: string;
  toLocationId?: string;
  toLocationCode?: string;
  requiredQty: number;
  pickedQty: number;
  status: PickTaskStatus;
}

export interface PickList {
  id: string;
  warehouseId: string;
  pickNumber: string;
  salesOrderId: string;
  soNumber: string;
  salesOrderStatus: SalesOrderStatus;
  customerName: string;
  status: PickListStatus;
  assignedTo?: string;
  completedAt?: string;
  tasks: PickTask[];
  createdAt: string;
  updatedAt: string;
}

export interface PackOrder {
  id: string;
  warehouseId: string;
  salesOrderId: string;
  soNumber: string;
  salesOrderStatus: SalesOrderStatus;
  customerName: string;
  packNumber: string;
  packedBy?: string;
  packedAt?: string;
  packageWeight?: number;
  status: PackOrderStatus;
  items: SalesOrderItem[];
  fullyPacked: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Shipment {
  id: string;
  warehouseId: string;
  salesOrderId: string;
  soNumber: string;
  salesOrderStatus: SalesOrderStatus;
  customerName: string;
  packOrderId: string;
  packNumber: string;
  shipmentNumber: string;
  carrier: Carrier;
  trackingNumber: string;
  shippedBy?: string;
  shippedAt?: string;
  status: ShipmentStatus;
  createdAt: string;
}

export interface SalesOrder {
  id: string;
  warehouseId: string;
  soNumber: string;
  channel: SalesChannel;
  customerName: string;
  customerPhone?: string;
  shippingAddress?: string;
  status: SalesOrderStatus;
  note?: string;
  items: SalesOrderItem[];
  pickList?: PickList | null;
  packOrder?: PackOrder | null;
  shipment?: Shipment | null;
  createdAt: string;
  updatedAt: string;
}

export type ReturnReason = "COD_REFUSED" | "DAMAGED" | "WRONG_ITEM" | "CUSTOMER_CHANGE_MIND" | "OTHER";
export type ReturnStatus = "RECEIVED" | "COMPLETED" | "CANCELLED";
export type ReturnDisposition = "PENDING" | "RESTOCKED" | "WRITTEN_OFF" | "PARTIAL";
export type CycleCountStatus = "OPEN" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "CANCELLED";

export interface ReturnOrderItem {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  batchId?: string;
  batchNumber?: string;
  returnedQty: number;
  goodQty: number;
  damagedQty: number;
  restockLocationId?: string;
  restockLocationCode?: string;
  disposition: ReturnDisposition;
}

export interface ReturnOrder {
  id: string;
  warehouseId: string;
  rmaNumber: string;
  salesOrderId?: string;
  soNumber?: string;
  reason: ReturnReason;
  quarantineLocationId: string;
  quarantineLocationCode: string;
  status: ReturnStatus;
  receivedBy?: string;
  receivedAt?: string;
  inspectedBy?: string;
  inspectedAt?: string;
  note?: string;
  items: ReturnOrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface CycleCountItem {
  id: string;
  locationId: string;
  locationCode: string;
  productId: string;
  sku: string;
  productName: string;
  batchId?: string;
  batchNumber?: string;
  systemQty?: number | null;
  countedQty?: number | null;
  varianceQty?: number | null;
  note?: string;
}

export interface CycleCountSession {
  id: string;
  warehouseId: string;
  sessionNumber: string;
  zoneId?: string;
  zoneCode?: string;
  blindCount: boolean;
  status: CycleCountStatus;
  assignedTo?: string;
  approvedBy?: string;
  approvedAt?: string;
  note?: string;
  items: CycleCountItem[];
  createdAt: string;
  updatedAt: string;
}

export interface PendingTasks {
  putawayPending: number;
  pickPending: number;
  packInProgress: number;
  returnPending: number;
  cycleCountPendingApproval: number;
}

export interface ChannelCount {
  channel: SalesChannel;
  orderCount: number;
}

export interface DailyFlow {
  date: string;
  inboundQty: number;
  outboundQty: number;
}

export interface TopMovingSku {
  productId: string;
  sku: string;
  productName: string;
  shippedQty: number;
}

export interface DeadStockItem {
  productId: string;
  sku: string;
  productName: string;
  totalOnHand: number;
  lastShippedAt?: string | null;
}

export type CircuitBreakerState = "CLOSED" | "OPEN" | "HALF_OPEN" | "DISABLED" | "FORCED_OPEN" | "METRICS_ONLY";
export type OutboxStatus = "PENDING" | "PROCESSING" | "PUBLISHED" | "DEAD";
export type OutboxEventType = "INVENTORY_SYNC_REQUIRED" | "SHIPMENT_DISPATCHED" | "RETURN_COMPLETED";
export type OutboxTargetChannel = "ECOMMERCE_SYNC" | "CARRIER_WEBHOOK";
export type ResiliencePartner = "ecommerceSync" | "carrierWebhook";

export interface CircuitBreakerStatus {
  name: ResiliencePartner | string;
  state: CircuitBreakerState;
  failureRate: number;
  bufferedCalls: number;
  failedCalls: number;
  successfulCalls: number;
  notPermittedCalls: number;
}

export interface FaultInjectionConfig {
  enabled: boolean;
  failureRate: number;
  delayMs: number;
}

export interface ResilienceStatus {
  circuitBreakers: CircuitBreakerStatus[];
  outboxCounts: Record<string, number>;
  faultInjection: Record<string, FaultInjectionConfig>;
}

export interface OutboxEvent {
  id: string;
  warehouseId?: string | null;
  aggregateType: string;
  aggregateId: string;
  eventType: OutboxEventType | string;
  targetChannel: OutboxTargetChannel | string;
  payload: string;
  correlationId?: string | null;
  status: OutboxStatus;
  retryCount: number;
  maxRetries: number;
  nextRetryAt: string;
  lastError?: string | null;
  createdAt: string;
  processedAt?: string | null;
}

export interface OutboxProcessResult {
  claimed: number;
  published: number;
  retried: number;
  dead: number;
}

export interface DashboardOverview {
  totalSkusInStock: number;
  totalOnHand: number;
  totalAvailable: number;
  totalAllocated: number;
  lowStockCount: number;
  expiringBatchCount: number;
  warehouseUtilizationPercent: number;
  pendingTasks: PendingTasks;
  ordersByChannel: ChannelCount[];
  inboundOutboundTrend: DailyFlow[];
  topMovingSkus: TopMovingSku[];
  deadStock: DeadStockItem[];
}
