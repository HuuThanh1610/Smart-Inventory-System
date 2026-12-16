package com.thanhnh.smartinventory.inbound.service;

import com.thanhnh.smartinventory.common.api.PageResponse;
import com.thanhnh.smartinventory.common.exception.BadRequestException;
import com.thanhnh.smartinventory.common.exception.ResourceNotFoundException;
import com.thanhnh.smartinventory.common.security.AuthenticatedUser;
import com.thanhnh.smartinventory.common.security.WarehouseAccessGuard;
import com.thanhnh.smartinventory.inbound.domain.PutawayTask;
import com.thanhnh.smartinventory.inbound.domain.PutawayTaskStatus;
import com.thanhnh.smartinventory.inbound.dto.ConfirmPutawayRequest;
import com.thanhnh.smartinventory.inbound.dto.PutawayTaskResponse;
import com.thanhnh.smartinventory.inbound.repository.PutawayTaskRepository;
import com.thanhnh.smartinventory.inventory.domain.MovementType;
import com.thanhnh.smartinventory.inventory.domain.ReferenceType;
import com.thanhnh.smartinventory.inventory.service.IdempotencyService;
import com.thanhnh.smartinventory.inventory.service.InventoryStockService;
import com.thanhnh.smartinventory.resilience.domain.OutboxAggregateType;
import com.thanhnh.smartinventory.resilience.service.OutboxService;
import com.thanhnh.smartinventory.warehouse.domain.Location;
import com.thanhnh.smartinventory.warehouse.domain.ZoneType;
import com.thanhnh.smartinventory.warehouse.repository.LocationRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Service
public class PutawayTaskService {

    private final PutawayTaskRepository putawayTaskRepository;
    private final LocationRepository locationRepository;
    private final InventoryStockService inventoryStockService;
    private final WarehouseAccessGuard warehouseAccessGuard;
    private final IdempotencyService idempotencyService;
    private final OutboxService outboxService;

    public PutawayTaskService(
            PutawayTaskRepository putawayTaskRepository,
            LocationRepository locationRepository,
            InventoryStockService inventoryStockService,
            WarehouseAccessGuard warehouseAccessGuard,
            IdempotencyService idempotencyService,
            OutboxService outboxService
    ) {
        this.putawayTaskRepository = putawayTaskRepository;
        this.locationRepository = locationRepository;
        this.inventoryStockService = inventoryStockService;
        this.warehouseAccessGuard = warehouseAccessGuard;
        this.idempotencyService = idempotencyService;
        this.outboxService = outboxService;
    }

    @Transactional(readOnly = true)
    public PageResponse<PutawayTaskResponse> search(PutawayTaskStatus status, String keyword, Pageable pageable) {
        UUID warehouseId = warehouseAccessGuard.requireCurrentWarehouse();
        String q = keyword == null || keyword.isBlank() ? "" : keyword.trim();
        return PageResponse.of(
                putawayTaskRepository.search(warehouseId, status, q, pageable).map(PutawayTaskResponse::from)
        );
    }

    @Transactional(readOnly = true)
    public PutawayTaskResponse get(UUID id) {
        UUID warehouseId = warehouseAccessGuard.requireCurrentWarehouse();
        return PutawayTaskResponse.from(putawayTaskRepository.findByIdAndWarehouseId(id, warehouseId)
                .orElseThrow(() -> new ResourceNotFoundException("Put-away task not found")));
    }

    @Transactional
    public PutawayTaskResponse confirm(
            UUID id,
            ConfirmPutawayRequest request,
            String idempotencyKey,
            AuthenticatedUser user
    ) {
        UUID warehouseId = warehouseAccessGuard.requireCurrentWarehouse();
        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            var cached = idempotencyService.find(warehouseId, idempotencyKey, PutawayTaskResponse.class);
            if (cached.isPresent()) {
                return cached.get();
            }
        }

        PutawayTask task = putawayTaskRepository.lockByIdAndWarehouseId(id, warehouseId)
                .orElseThrow(() -> new ResourceNotFoundException("Put-away task not found"));
        if (task.getStatus() == PutawayTaskStatus.COMPLETED) {
            PutawayTaskResponse already = PutawayTaskResponse.from(task);
            idempotencyService.store(warehouseId, idempotencyKey, already);
            return already;
        }
        if (task.getStatus() == PutawayTaskStatus.CANCELLED) {
            throw new BadRequestException("Cancelled put-away tasks cannot be confirmed");
        }

        Location actual = resolveActualLocation(warehouseId, task, request);
        inventoryStockService.decrease(
                task.getWarehouse(),
                task.getFromLocation(),
                task.getProduct(),
                task.getBatch(),
                task.getQuantity()
        );
        inventoryStockService.increase(
                task.getWarehouse(),
                actual,
                task.getProduct(),
                task.getBatch(),
                task.getQuantity()
        );
        inventoryStockService.recordMovement(
                task.getWarehouse(),
                task.getProduct(),
                task.getBatch(),
                task.getFromLocation(),
                actual,
                task.getQuantity(),
                MovementType.PUTAWAY,
                ReferenceType.PUTAWAY_TASK,
                task.getId(),
                "Put-away to " + actual.getCode()
        );

        task.setActualLocation(actual);
        task.setStatus(PutawayTaskStatus.COMPLETED);
        task.setAssignedTo(user.getUsername());
        task.setCompletedAt(Instant.now());

        outboxService.publishInventorySync(
                warehouseId,
                OutboxAggregateType.INVENTORY,
                task.getProduct().getId(),
                Map.of(
                        "sku", task.getProduct().getSku(),
                        "source", "PUTAWAY",
                        "putawayTaskId", task.getId(),
                        "quantity", task.getQuantity()
                )
        );

        PutawayTaskResponse response = PutawayTaskResponse.from(task);
        idempotencyService.store(warehouseId, idempotencyKey, response);
        return response;
    }

    private Location resolveActualLocation(UUID warehouseId, PutawayTask task, ConfirmPutawayRequest request) {
        UUID targetId = request != null && request.actualLocationId() != null
                ? request.actualLocationId()
                : (task.getSuggestedLocation() == null ? null : task.getSuggestedLocation().getId());
        if (targetId == null) {
            throw new BadRequestException("A STORAGE location is required to confirm put-away");
        }
        Location location = locationRepository.findByIdAndWarehouseId(targetId, warehouseId)
                .orElseThrow(() -> new ResourceNotFoundException("Put-away location not found"));
        if (location.getZone().getType() != ZoneType.STORAGE) {
            throw new BadRequestException("Put-away location must belong to a STORAGE zone");
        }
        return location;
    }
}
