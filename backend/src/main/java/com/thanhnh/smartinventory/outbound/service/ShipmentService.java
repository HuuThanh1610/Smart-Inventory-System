package com.thanhnh.smartinventory.outbound.service;

import com.thanhnh.smartinventory.common.api.PageResponse;
import com.thanhnh.smartinventory.common.exception.BadRequestException;
import com.thanhnh.smartinventory.common.exception.ResourceNotFoundException;
import com.thanhnh.smartinventory.common.security.AuthenticatedUser;
import com.thanhnh.smartinventory.common.security.WarehouseAccessGuard;
import com.thanhnh.smartinventory.inbound.service.DocumentNumberService;
import com.thanhnh.smartinventory.inventory.domain.MovementType;
import com.thanhnh.smartinventory.inventory.domain.ReferenceType;
import com.thanhnh.smartinventory.inventory.service.IdempotencyService;
import com.thanhnh.smartinventory.inventory.service.InventoryStockService;
import com.thanhnh.smartinventory.resilience.service.OutboxService;
import com.thanhnh.smartinventory.outbound.domain.Carrier;
import com.thanhnh.smartinventory.outbound.domain.PackOrder;
import com.thanhnh.smartinventory.outbound.domain.PackOrderStatus;
import com.thanhnh.smartinventory.outbound.domain.PickList;
import com.thanhnh.smartinventory.outbound.domain.PickTask;
import com.thanhnh.smartinventory.outbound.domain.SalesOrder;
import com.thanhnh.smartinventory.outbound.domain.SalesOrderStatus;
import com.thanhnh.smartinventory.outbound.domain.Shipment;
import com.thanhnh.smartinventory.outbound.domain.ShipmentStatus;
import com.thanhnh.smartinventory.outbound.dto.CreateShipmentRequest;
import com.thanhnh.smartinventory.outbound.dto.ShipmentResponse;
import com.thanhnh.smartinventory.outbound.repository.SalesOrderRepository;
import com.thanhnh.smartinventory.outbound.repository.ShipmentRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Service
public class ShipmentService {

    private final ShipmentRepository shipmentRepository;
    private final SalesOrderRepository salesOrderRepository;
    private final InventoryStockService inventoryStockService;
    private final WarehouseAccessGuard warehouseAccessGuard;
    private final DocumentNumberService documentNumberService;
    private final IdempotencyService idempotencyService;
    private final OutboxService outboxService;

    public ShipmentService(
            ShipmentRepository shipmentRepository,
            SalesOrderRepository salesOrderRepository,
            InventoryStockService inventoryStockService,
            WarehouseAccessGuard warehouseAccessGuard,
            DocumentNumberService documentNumberService,
            IdempotencyService idempotencyService,
            OutboxService outboxService
    ) {
        this.shipmentRepository = shipmentRepository;
        this.salesOrderRepository = salesOrderRepository;
        this.inventoryStockService = inventoryStockService;
        this.warehouseAccessGuard = warehouseAccessGuard;
        this.documentNumberService = documentNumberService;
        this.idempotencyService = idempotencyService;
        this.outboxService = outboxService;
    }

    @Transactional(readOnly = true)
    public PageResponse<ShipmentResponse> search(Carrier carrier, String keyword, Pageable pageable) {
        UUID warehouseId = warehouseAccessGuard.requireCurrentWarehouse();
        return PageResponse.of(
                shipmentRepository.search(warehouseId, carrier, blankToEmpty(keyword), pageable)
                        .map(ShipmentResponse::from)
        );
    }

    @Transactional
    public ShipmentResponse create(
            CreateShipmentRequest request,
            String idempotencyKey,
            AuthenticatedUser user
    ) {
        UUID warehouseId = warehouseAccessGuard.requireCurrentWarehouse();
        ShipmentResponse cached = cachedResponse(warehouseId, idempotencyKey);
        if (cached != null) {
            return cached;
        }

        SalesOrder order = salesOrderRepository.lockByIdAndWarehouseId(request.salesOrderId(), warehouseId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales order not found"));
        if (order.getPickList() != null) {
            order.getPickList().getTasks().forEach(task -> {
                if (task.getToLocation() != null) {
                    task.getToLocation().getCode();
                }
                task.getProduct().getSku();
            });
        }
        if (order.getPackOrder() != null) {
            order.getPackOrder().getPackNumber();
        }
        if (order.getStatus() == SalesOrderStatus.SHIPPED && order.getShipment() != null) {
            ShipmentResponse already = ShipmentResponse.from(order.getShipment());
            idempotencyService.store(warehouseId, idempotencyKey, already);
            return already;
        }
        if (order.getStatus() != SalesOrderStatus.PACKED) {
            throw new BadRequestException("Sales order must be PACKED before shipping");
        }
        PackOrder packOrder = order.getPackOrder();
        if (packOrder == null || packOrder.getStatus() != PackOrderStatus.COMPLETED) {
            throw new BadRequestException("Pack order must be completed before shipping");
        }

        Shipment shipment = new Shipment();
        shipment.setWarehouse(order.getWarehouse());
        shipment.setSalesOrder(order);
        shipment.setPackOrder(packOrder);
        shipment.setShipmentNumber(uniqueShipmentNumber());
        shipment.setCarrier(request.carrier());
        shipment.setTrackingNumber(request.trackingNumber().trim());
        shipment.setShippedBy(user.getUsername());
        shipment.setShippedAt(Instant.now());
        shipment.setStatus(ShipmentStatus.SHIPPED);
        Shipment saved = shipmentRepository.save(shipment);

        PickList pickList = order.getPickList();
        if (pickList == null) {
            throw new BadRequestException("Sales order has no pick list to ship");
        }
        for (PickTask task : pickList.getTasks()) {
            if (task.getToLocation() == null) {
                throw new BadRequestException("Pick task is missing PACKING destination");
            }
            inventoryStockService.shipAllocated(
                    order.getWarehouse(),
                    task.getToLocation(),
                    task.getProduct(),
                    task.getBatch(),
                    task.getRequiredQty()
            );
            inventoryStockService.recordMovement(
                    order.getWarehouse(),
                    task.getProduct(),
                    task.getBatch(),
                    task.getToLocation(),
                    null,
                    task.getRequiredQty(),
                    MovementType.SHIP,
                    ReferenceType.SHIPMENT,
                    saved.getId(),
                    "Ship " + saved.getShipmentNumber()
            );
        }

        order.setShipment(saved);
        order.setStatus(SalesOrderStatus.SHIPPED);

        outboxService.publishShipmentDispatched(
                warehouseId,
                saved.getId(),
                Map.of(
                        "salesOrderId", order.getId(),
                        "soNumber", order.getSoNumber(),
                        "shipmentNumber", saved.getShipmentNumber(),
                        "carrier", saved.getCarrier().name(),
                        "trackingNumber", saved.getTrackingNumber()
                )
        );

        ShipmentResponse response = ShipmentResponse.from(saved);
        idempotencyService.store(warehouseId, idempotencyKey, response);
        return response;
    }

    private ShipmentResponse cachedResponse(UUID warehouseId, String idempotencyKey) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            return null;
        }
        return idempotencyService.find(warehouseId, idempotencyKey, ShipmentResponse.class).orElse(null);
    }

    private String uniqueShipmentNumber() {
        for (int i = 0; i < 8; i++) {
            String candidate = documentNumberService.nextShipmentNumber();
            if (!shipmentRepository.existsByShipmentNumber(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("Unable to allocate a unique shipment number");
    }

    private String blankToEmpty(String value) {
        return value == null || value.isBlank() ? "" : value.trim();
    }
}
