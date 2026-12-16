package com.thanhnh.smartinventory.returns.service;

import com.thanhnh.smartinventory.common.api.PageResponse;
import com.thanhnh.smartinventory.common.exception.BadRequestException;
import com.thanhnh.smartinventory.common.exception.ResourceNotFoundException;
import com.thanhnh.smartinventory.common.security.AuthenticatedUser;
import com.thanhnh.smartinventory.common.security.WarehouseAccessGuard;
import com.thanhnh.smartinventory.inbound.service.DocumentNumberService;
import com.thanhnh.smartinventory.inventory.domain.Batch;
import com.thanhnh.smartinventory.inventory.domain.MovementType;
import com.thanhnh.smartinventory.inventory.domain.ReferenceType;
import com.thanhnh.smartinventory.inventory.repository.BatchRepository;
import com.thanhnh.smartinventory.inventory.service.IdempotencyService;
import com.thanhnh.smartinventory.inventory.service.InventoryStockService;
import com.thanhnh.smartinventory.resilience.service.OutboxService;
import com.thanhnh.smartinventory.outbound.domain.SalesOrder;
import com.thanhnh.smartinventory.outbound.domain.SalesOrderItem;
import com.thanhnh.smartinventory.outbound.domain.SalesOrderStatus;
import com.thanhnh.smartinventory.outbound.repository.SalesOrderRepository;
import com.thanhnh.smartinventory.outbound.service.OutboundLocationService;
import com.thanhnh.smartinventory.product.domain.Product;
import com.thanhnh.smartinventory.product.repository.ProductRepository;
import com.thanhnh.smartinventory.returns.domain.ReturnDisposition;
import com.thanhnh.smartinventory.returns.domain.ReturnOrder;
import com.thanhnh.smartinventory.returns.domain.ReturnOrderItem;
import com.thanhnh.smartinventory.returns.domain.ReturnReason;
import com.thanhnh.smartinventory.returns.domain.ReturnStatus;
import com.thanhnh.smartinventory.returns.dto.CreateReturnRequest;
import com.thanhnh.smartinventory.returns.dto.InspectReturnItemRequest;
import com.thanhnh.smartinventory.returns.dto.InspectReturnRequest;
import com.thanhnh.smartinventory.returns.dto.ReturnItemRequest;
import com.thanhnh.smartinventory.returns.dto.ReturnOrderResponse;
import com.thanhnh.smartinventory.returns.repository.ReturnOrderRepository;
import com.thanhnh.smartinventory.warehouse.domain.Location;
import com.thanhnh.smartinventory.warehouse.domain.LocationStatus;
import com.thanhnh.smartinventory.warehouse.domain.Warehouse;
import com.thanhnh.smartinventory.warehouse.domain.ZoneType;
import com.thanhnh.smartinventory.warehouse.repository.LocationRepository;
import com.thanhnh.smartinventory.warehouse.service.WarehouseService;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class ReturnOrderService {

    private final ReturnOrderRepository returnOrderRepository;
    private final SalesOrderRepository salesOrderRepository;
    private final ProductRepository productRepository;
    private final BatchRepository batchRepository;
    private final LocationRepository locationRepository;
    private final InventoryStockService inventoryStockService;
    private final OutboundLocationService outboundLocationService;
    private final WarehouseService warehouseService;
    private final WarehouseAccessGuard warehouseAccessGuard;
    private final DocumentNumberService documentNumberService;
    private final IdempotencyService idempotencyService;
    private final OutboxService outboxService;

    public ReturnOrderService(
            ReturnOrderRepository returnOrderRepository,
            SalesOrderRepository salesOrderRepository,
            ProductRepository productRepository,
            BatchRepository batchRepository,
            LocationRepository locationRepository,
            InventoryStockService inventoryStockService,
            OutboundLocationService outboundLocationService,
            WarehouseService warehouseService,
            WarehouseAccessGuard warehouseAccessGuard,
            DocumentNumberService documentNumberService,
            IdempotencyService idempotencyService,
            OutboxService outboxService
    ) {
        this.returnOrderRepository = returnOrderRepository;
        this.salesOrderRepository = salesOrderRepository;
        this.productRepository = productRepository;
        this.batchRepository = batchRepository;
        this.locationRepository = locationRepository;
        this.inventoryStockService = inventoryStockService;
        this.outboundLocationService = outboundLocationService;
        this.warehouseService = warehouseService;
        this.warehouseAccessGuard = warehouseAccessGuard;
        this.documentNumberService = documentNumberService;
        this.idempotencyService = idempotencyService;
        this.outboxService = outboxService;
    }

    @Transactional(readOnly = true)
    public PageResponse<ReturnOrderResponse> search(
            ReturnStatus status,
            ReturnReason reason,
            String keyword,
            Pageable pageable
    ) {
        UUID warehouseId = warehouseAccessGuard.requireCurrentWarehouse();
        return PageResponse.of(
                returnOrderRepository.search(warehouseId, status, reason, blankToEmpty(keyword), pageable)
                        .map(ReturnOrderResponse::summary)
        );
    }

    @Transactional(readOnly = true)
    public ReturnOrderResponse get(UUID id) {
        return ReturnOrderResponse.from(getEntity(id));
    }

    @Transactional
    public ReturnOrderResponse create(CreateReturnRequest request, String idempotencyKey, AuthenticatedUser user) {
        UUID warehouseId = warehouseAccessGuard.requireCurrentWarehouse();
        ReturnOrderResponse cached = cachedResponse(warehouseId, idempotencyKey);
        if (cached != null) {
            return cached;
        }

        Warehouse warehouse = warehouseService.getEntity(warehouseId);
        Location quarantine = resolveQuarantine(request.quarantineLocationId(), warehouseId);
        SalesOrder salesOrder = null;
        if (request.salesOrderId() != null) {
            salesOrder = salesOrderRepository.findByIdAndWarehouseId(request.salesOrderId(), warehouseId)
                    .orElseThrow(() -> new ResourceNotFoundException("Sales order not found"));
            if (salesOrder.getStatus() != SalesOrderStatus.SHIPPED) {
                throw new BadRequestException("Sales order must be SHIPPED before creating a return");
            }
        }

        List<ReturnItemRequest> lines = request.items();
        if ((lines == null || lines.isEmpty()) && salesOrder != null) {
            lines = salesOrder.getItems().stream()
                    .map(item -> new ReturnItemRequest(item.getProduct().getId(), null, item.getOrderedQty()))
                    .toList();
        }
        if (lines == null || lines.isEmpty()) {
            throw new BadRequestException("Return items are required");
        }

        ReturnOrder order = new ReturnOrder();
        order.setWarehouse(warehouse);
        order.setRmaNumber(uniqueRmaNumber());
        order.setSalesOrder(salesOrder);
        order.setReason(request.reason());
        order.setQuarantineLocation(quarantine);
        order.setStatus(ReturnStatus.RECEIVED);
        order.setReceivedBy(user.getUsername());
        order.setReceivedAt(Instant.now());
        order.setNote(request.note());

        for (ReturnItemRequest line : lines) {
            Product product = productRepository.findById(line.productId())
                    .orElseThrow(() -> new ResourceNotFoundException("Product not found"));
            if (salesOrder != null && salesOrder.getItems().stream()
                    .map(SalesOrderItem::getProduct)
                    .noneMatch(p -> p.getId().equals(product.getId()))) {
                throw new BadRequestException("SKU " + product.getSku() + " does not belong to the sales order");
            }
            Batch batch = requireBatch(line.batchId(), product);
            ReturnOrderItem item = new ReturnOrderItem();
            item.setProduct(product);
            item.setBatch(batch);
            item.setReturnedQty(line.returnedQty());
            item.setGoodQty(BigDecimal.ZERO);
            item.setDamagedQty(BigDecimal.ZERO);
            item.setDisposition(ReturnDisposition.PENDING);
            order.addItem(item);
        }

        ReturnOrder saved = returnOrderRepository.save(order);
        for (ReturnOrderItem item : saved.getItems()) {
            inventoryStockService.increase(
                    warehouse, quarantine, item.getProduct(), item.getBatch(), item.getReturnedQty());
            inventoryStockService.recordMovement(
                    warehouse,
                    item.getProduct(),
                    item.getBatch(),
                    null,
                    quarantine,
                    item.getReturnedQty(),
                    MovementType.RETURN,
                    ReferenceType.RETURN,
                    saved.getId(),
                    "Receive " + saved.getRmaNumber()
            );
        }

        ReturnOrderResponse response = ReturnOrderResponse.from(getEntity(saved.getId()));
        idempotencyService.store(warehouseId, idempotencyKey, response);
        return response;
    }

    @Transactional
    public ReturnOrderResponse inspect(
            UUID id,
            InspectReturnRequest request,
            String idempotencyKey,
            AuthenticatedUser user
    ) {
        UUID warehouseId = warehouseAccessGuard.requireCurrentWarehouse();
        ReturnOrderResponse cached = cachedResponse(warehouseId, idempotencyKey);
        if (cached != null) {
            return cached;
        }

        ReturnOrder order = returnOrderRepository.lockByIdAndWarehouseId(id, warehouseId)
                .orElseThrow(() -> new ResourceNotFoundException("Return order not found"));
        order.getItems().forEach(item -> item.getProduct().getSku());
        if (order.getStatus() == ReturnStatus.COMPLETED) {
            ReturnOrderResponse already = ReturnOrderResponse.from(getEntity(id));
            idempotencyService.store(warehouseId, idempotencyKey, already);
            return already;
        }
        if (order.getStatus() != ReturnStatus.RECEIVED) {
            throw new BadRequestException("Return order must be RECEIVED before inspection");
        }

        Map<UUID, InspectReturnItemRequest> byId = new HashMap<>();
        for (InspectReturnItemRequest line : request.items()) {
            byId.put(line.itemId(), line);
        }
        if (byId.size() != order.getItems().size()) {
            throw new BadRequestException("Inspection must include every return item");
        }

        Location quarantine = order.getQuarantineLocation();
        for (ReturnOrderItem item : order.getItems()) {
            InspectReturnItemRequest line = byId.get(item.getId());
            if (line == null) {
                throw new BadRequestException("Missing inspection for return item");
            }
            if (line.goodQty().add(line.damagedQty()).compareTo(item.getReturnedQty()) != 0) {
                throw new BadRequestException("goodQty + damagedQty must equal returnedQty for SKU " + item.getProduct().getSku());
            }
            Location restock = null;
            if (line.goodQty().compareTo(BigDecimal.ZERO) > 0) {
                if (line.restockLocationId() == null) {
                    throw new BadRequestException("A STORAGE restock location is required when goodQty > 0");
                }
                restock = outboundLocationService.requireLocation(
                        line.restockLocationId(), warehouseId, "Restock location not found");
                if (restock.getZone() == null || restock.getZone().getType() != ZoneType.STORAGE) {
                    throw new BadRequestException("Restock location must belong to a STORAGE zone");
                }
            }

            inventoryStockService.decrease(
                    order.getWarehouse(), quarantine, item.getProduct(), item.getBatch(), item.getReturnedQty());

            if (line.goodQty().compareTo(BigDecimal.ZERO) > 0) {
                inventoryStockService.increase(
                        order.getWarehouse(), restock, item.getProduct(), item.getBatch(), line.goodQty());
                inventoryStockService.recordMovement(
                        order.getWarehouse(),
                        item.getProduct(),
                        item.getBatch(),
                        quarantine,
                        restock,
                        line.goodQty(),
                        MovementType.PUTAWAY,
                        ReferenceType.RETURN,
                        order.getId(),
                        "Restock " + order.getRmaNumber()
                );
            }
            if (line.damagedQty().compareTo(BigDecimal.ZERO) > 0) {
                inventoryStockService.recordMovement(
                        order.getWarehouse(),
                        item.getProduct(),
                        item.getBatch(),
                        quarantine,
                        null,
                        line.damagedQty(),
                        MovementType.ADJUSTMENT,
                        ReferenceType.RETURN,
                        order.getId(),
                        "WRITE_OFF_DAMAGED_RETURN"
                );
            }

            item.setGoodQty(line.goodQty());
            item.setDamagedQty(line.damagedQty());
            item.setRestockLocation(restock);
            if (line.damagedQty().compareTo(BigDecimal.ZERO) == 0) {
                item.setDisposition(ReturnDisposition.RESTOCKED);
            } else if (line.goodQty().compareTo(BigDecimal.ZERO) == 0) {
                item.setDisposition(ReturnDisposition.WRITTEN_OFF);
            } else {
                item.setDisposition(ReturnDisposition.PARTIAL);
            }
        }

        order.setStatus(ReturnStatus.COMPLETED);
        order.setInspectedBy(user.getUsername());
        order.setInspectedAt(Instant.now());

        outboxService.publishReturnCompleted(
                warehouseId,
                order.getId(),
                Map.of(
                        "rmaNumber", order.getRmaNumber(),
                        "source", "RETURN_QC"
                )
        );

        ReturnOrderResponse response = ReturnOrderResponse.from(getEntity(id));
        idempotencyService.store(warehouseId, idempotencyKey, response);
        return response;
    }

    private Location resolveQuarantine(UUID locationId, UUID warehouseId) {
        Location location = locationId == null
                ? defaultQuarantine(warehouseId)
                : outboundLocationService.requireLocation(locationId, warehouseId, "Quarantine location not found");
        if (location.getZone() == null || location.getZone().getType() != ZoneType.QUARANTINE) {
            throw new BadRequestException("Location must belong to a QUARANTINE zone");
        }
        return location;
    }

    private Location defaultQuarantine(UUID warehouseId) {
        List<Location> locations = locationRepository.findStorageAvailable(
                warehouseId, ZoneType.QUARANTINE, LocationStatus.AVAILABLE);
        if (locations.isEmpty()) {
            throw new BadRequestException("Warehouse has no available QUARANTINE location");
        }
        return locations.getFirst();
    }

    private Batch requireBatch(UUID batchId, Product product) {
        if (batchId == null) {
            return null;
        }
        Batch batch = batchRepository.findById(batchId)
                .orElseThrow(() -> new ResourceNotFoundException("Batch not found"));
        if (!batch.getProduct().getId().equals(product.getId())) {
            throw new BadRequestException("Batch does not belong to the selected product");
        }
        return batch;
    }

    private ReturnOrder getEntity(UUID id) {
        UUID warehouseId = warehouseAccessGuard.requireCurrentWarehouse();
        return returnOrderRepository.findByIdAndWarehouseId(id, warehouseId)
                .orElseThrow(() -> new ResourceNotFoundException("Return order not found"));
    }

    private ReturnOrderResponse cachedResponse(UUID warehouseId, String idempotencyKey) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            return null;
        }
        return idempotencyService.find(warehouseId, idempotencyKey, ReturnOrderResponse.class).orElse(null);
    }

    private String uniqueRmaNumber() {
        for (int i = 0; i < 8; i++) {
            String candidate = documentNumberService.nextRmaNumber();
            if (!returnOrderRepository.existsByRmaNumber(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("Unable to allocate a unique RMA number");
    }

    private String blankToEmpty(String value) {
        return value == null || value.isBlank() ? "" : value.trim();
    }
}
