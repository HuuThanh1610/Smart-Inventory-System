package com.thanhnh.smartinventory.audit.service;

import com.thanhnh.smartinventory.audit.domain.CycleCountItem;
import com.thanhnh.smartinventory.audit.domain.CycleCountSession;
import com.thanhnh.smartinventory.audit.domain.CycleCountStatus;
import com.thanhnh.smartinventory.audit.dto.CreateCycleCountRequest;
import com.thanhnh.smartinventory.audit.dto.CycleCountSessionResponse;
import com.thanhnh.smartinventory.audit.dto.RejectCycleCountRequest;
import com.thanhnh.smartinventory.audit.dto.SubmitCycleCountItemRequest;
import com.thanhnh.smartinventory.audit.dto.SubmitCycleCountRequest;
import com.thanhnh.smartinventory.audit.repository.CycleCountSessionRepository;
import com.thanhnh.smartinventory.auth.domain.UserRole;
import com.thanhnh.smartinventory.common.api.PageResponse;
import com.thanhnh.smartinventory.common.exception.BadRequestException;
import com.thanhnh.smartinventory.common.exception.ResourceNotFoundException;
import com.thanhnh.smartinventory.common.security.AuthenticatedUser;
import com.thanhnh.smartinventory.common.security.WarehouseAccessGuard;
import com.thanhnh.smartinventory.inbound.service.DocumentNumberService;
import com.thanhnh.smartinventory.inventory.domain.InventoryStock;
import com.thanhnh.smartinventory.inventory.domain.MovementType;
import com.thanhnh.smartinventory.inventory.domain.ReferenceType;
import com.thanhnh.smartinventory.inventory.repository.InventoryStockRepository;
import com.thanhnh.smartinventory.inventory.service.IdempotencyService;
import com.thanhnh.smartinventory.inventory.service.InventoryStockService;
import com.thanhnh.smartinventory.resilience.domain.OutboxAggregateType;
import com.thanhnh.smartinventory.resilience.service.OutboxService;
import com.thanhnh.smartinventory.warehouse.domain.Warehouse;
import com.thanhnh.smartinventory.warehouse.domain.Zone;
import com.thanhnh.smartinventory.warehouse.repository.ZoneRepository;
import com.thanhnh.smartinventory.warehouse.service.WarehouseService;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class CycleCountService {

    private final CycleCountSessionRepository cycleCountSessionRepository;
    private final InventoryStockRepository inventoryStockRepository;
    private final InventoryStockService inventoryStockService;
    private final ZoneRepository zoneRepository;
    private final WarehouseService warehouseService;
    private final WarehouseAccessGuard warehouseAccessGuard;
    private final DocumentNumberService documentNumberService;
    private final IdempotencyService idempotencyService;
    private final OutboxService outboxService;

    public CycleCountService(
            CycleCountSessionRepository cycleCountSessionRepository,
            InventoryStockRepository inventoryStockRepository,
            InventoryStockService inventoryStockService,
            ZoneRepository zoneRepository,
            WarehouseService warehouseService,
            WarehouseAccessGuard warehouseAccessGuard,
            DocumentNumberService documentNumberService,
            IdempotencyService idempotencyService,
            OutboxService outboxService
    ) {
        this.cycleCountSessionRepository = cycleCountSessionRepository;
        this.inventoryStockRepository = inventoryStockRepository;
        this.inventoryStockService = inventoryStockService;
        this.zoneRepository = zoneRepository;
        this.warehouseService = warehouseService;
        this.warehouseAccessGuard = warehouseAccessGuard;
        this.documentNumberService = documentNumberService;
        this.idempotencyService = idempotencyService;
        this.outboxService = outboxService;
    }

    @Transactional(readOnly = true)
    public PageResponse<CycleCountSessionResponse> search(CycleCountStatus status, Pageable pageable) {
        UUID warehouseId = warehouseAccessGuard.requireCurrentWarehouse();
        return PageResponse.of(
                cycleCountSessionRepository.search(warehouseId, status, pageable)
                        .map(CycleCountSessionResponse::summary)
        );
    }

    @Transactional(readOnly = true)
    public CycleCountSessionResponse get(UUID id, AuthenticatedUser user) {
        CycleCountSession session = getEntity(id);
        return CycleCountSessionResponse.from(session, hideSystemQty(session, user));
    }

    @Transactional
    public CycleCountSessionResponse create(CreateCycleCountRequest request, AuthenticatedUser user) {
        UUID warehouseId = warehouseAccessGuard.requireCurrentWarehouse();
        Warehouse warehouse = warehouseService.getEntity(warehouseId);
        Zone zone = null;
        if (request.zoneId() != null) {
            zone = zoneRepository.findByIdAndWarehouseId(request.zoneId(), warehouseId)
                    .orElseThrow(() -> new ResourceNotFoundException("Zone not found"));
        }
        List<InventoryStock> stocks = inventoryStockRepository.findOnHandForCycleCount(
                warehouseId, zone == null ? null : zone.getId());
        if (stocks.isEmpty()) {
            throw new BadRequestException("No on-hand stock to count in the selected scope");
        }

        CycleCountSession session = new CycleCountSession();
        session.setWarehouse(warehouse);
        session.setSessionNumber(uniqueSessionNumber());
        session.setZone(zone);
        session.setBlindCount(request.resolvedBlindCount());
        session.setStatus(CycleCountStatus.OPEN);
        session.setAssignedTo(user.getUsername());
        session.setNote(request.note());
        for (InventoryStock stock : stocks) {
            CycleCountItem item = new CycleCountItem();
            item.setLocation(stock.getLocation());
            item.setProduct(stock.getProduct());
            item.setBatch(stock.getBatch());
            item.setSystemQty(stock.getQuantityOnHand());
            session.addItem(item);
        }
        CycleCountSession saved = cycleCountSessionRepository.save(session);
        return CycleCountSessionResponse.from(getEntity(saved.getId()), hideSystemQty(saved, user));
    }

    @Transactional
    public CycleCountSessionResponse submit(UUID id, SubmitCycleCountRequest request, AuthenticatedUser user) {
        UUID warehouseId = warehouseAccessGuard.requireCurrentWarehouse();
        CycleCountSession session = cycleCountSessionRepository.lockByIdAndWarehouseId(id, warehouseId)
                .orElseThrow(() -> new ResourceNotFoundException("Cycle count session not found"));
        session.getItems().forEach(item -> item.getProduct().getSku());
        if (session.getStatus() != CycleCountStatus.OPEN) {
            throw new BadRequestException("Only OPEN cycle counts can be submitted");
        }

        Map<UUID, SubmitCycleCountItemRequest> byId = new HashMap<>();
        for (SubmitCycleCountItemRequest line : request.items()) {
            byId.put(line.itemId(), line);
        }
        if (byId.size() != session.getItems().size()) {
            throw new BadRequestException("Submit must include every cycle count item");
        }

        boolean hasVariance = false;
        for (CycleCountItem item : session.getItems()) {
            SubmitCycleCountItemRequest line = byId.get(item.getId());
            if (line == null) {
                throw new BadRequestException("Missing counted quantity for an item");
            }
            BigDecimal variance = line.countedQty().subtract(item.getSystemQty());
            item.setCountedQty(line.countedQty());
            item.setVarianceQty(variance);
            item.setNote(line.note());
            if (variance.compareTo(BigDecimal.ZERO) != 0) {
                hasVariance = true;
            }
        }
        session.setStatus(hasVariance ? CycleCountStatus.PENDING_APPROVAL : CycleCountStatus.APPROVED);
        if (!hasVariance) {
            session.setApprovedBy(user.getUsername());
            session.setApprovedAt(Instant.now());
        }
        return CycleCountSessionResponse.from(getEntity(id), hideSystemQty(session, user));
    }

    @Transactional
    public CycleCountSessionResponse approve(UUID id, String idempotencyKey, AuthenticatedUser user) {
        requireManager(user);
        UUID warehouseId = warehouseAccessGuard.requireCurrentWarehouse();
        CycleCountSessionResponse cached = cachedResponse(warehouseId, idempotencyKey);
        if (cached != null) {
            return cached;
        }

        CycleCountSession session = cycleCountSessionRepository.lockByIdAndWarehouseId(id, warehouseId)
                .orElseThrow(() -> new ResourceNotFoundException("Cycle count session not found"));
        session.getItems().forEach(item -> {
            item.getProduct().getSku();
            item.getLocation().getCode();
        });
        if (session.getStatus() == CycleCountStatus.APPROVED) {
            CycleCountSessionResponse already = CycleCountSessionResponse.from(getEntity(id), false);
            idempotencyService.store(warehouseId, idempotencyKey, already);
            return already;
        }
        if (session.getStatus() != CycleCountStatus.PENDING_APPROVAL) {
            throw new BadRequestException("Only PENDING_APPROVAL cycle counts can be approved");
        }

        for (CycleCountItem item : session.getItems()) {
            BigDecimal variance = item.getVarianceQty() == null ? BigDecimal.ZERO : item.getVarianceQty();
            if (variance.compareTo(BigDecimal.ZERO) == 0) {
                continue;
            }
            inventoryStockService.adjust(
                    session.getWarehouse(),
                    item.getLocation(),
                    item.getProduct(),
                    item.getBatch(),
                    variance
            );
            inventoryStockService.recordMovement(
                    session.getWarehouse(),
                    item.getProduct(),
                    item.getBatch(),
                    variance.compareTo(BigDecimal.ZERO) < 0 ? item.getLocation() : null,
                    variance.compareTo(BigDecimal.ZERO) > 0 ? item.getLocation() : null,
                    variance.abs(),
                    MovementType.ADJUSTMENT,
                    ReferenceType.ADJUSTMENT,
                    session.getId(),
                    (variance.compareTo(BigDecimal.ZERO) > 0 ? "Increase " : "Decrease ")
                            + session.getSessionNumber()
            );
        }
        session.setStatus(CycleCountStatus.APPROVED);
        session.setApprovedBy(user.getUsername());
        session.setApprovedAt(Instant.now());

        outboxService.publishInventorySync(
                warehouseId,
                OutboxAggregateType.INVENTORY,
                session.getId(),
                Map.of(
                        "source", "CYCLE_COUNT",
                        "sessionNumber", session.getSessionNumber()
                )
        );

        CycleCountSessionResponse response = CycleCountSessionResponse.from(getEntity(id), false);
        idempotencyService.store(warehouseId, idempotencyKey, response);
        return response;
    }

    @Transactional
    public CycleCountSessionResponse reject(UUID id, RejectCycleCountRequest request, AuthenticatedUser user) {
        requireManager(user);
        UUID warehouseId = warehouseAccessGuard.requireCurrentWarehouse();
        CycleCountSession session = cycleCountSessionRepository.lockByIdAndWarehouseId(id, warehouseId)
                .orElseThrow(() -> new ResourceNotFoundException("Cycle count session not found"));
        if (session.getStatus() != CycleCountStatus.PENDING_APPROVAL) {
            throw new BadRequestException("Only PENDING_APPROVAL cycle counts can be rejected");
        }
        if (request != null && request.shouldReopen()) {
            session.setStatus(CycleCountStatus.OPEN);
            session.getItems().forEach(item -> {
                item.setCountedQty(null);
                item.setVarianceQty(null);
            });
        } else {
            session.setStatus(CycleCountStatus.REJECTED);
        }
        return CycleCountSessionResponse.from(getEntity(id), hideSystemQty(session, user));
    }

    private boolean hideSystemQty(CycleCountSession session, AuthenticatedUser user) {
        return session.isBlindCount()
                && session.getStatus() == CycleCountStatus.OPEN
                && user.getRole() == UserRole.WAREHOUSE_STAFF;
    }

    private void requireManager(AuthenticatedUser user) {
        if (user.getRole() != UserRole.SUPER_ADMIN && user.getRole() != UserRole.WAREHOUSE_MANAGER) {
            throw new AccessDeniedException("Only managers can approve or reject cycle counts");
        }
    }

    private CycleCountSession getEntity(UUID id) {
        UUID warehouseId = warehouseAccessGuard.requireCurrentWarehouse();
        return cycleCountSessionRepository.findByIdAndWarehouseId(id, warehouseId)
                .orElseThrow(() -> new ResourceNotFoundException("Cycle count session not found"));
    }

    private CycleCountSessionResponse cachedResponse(UUID warehouseId, String idempotencyKey) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            return null;
        }
        return idempotencyService.find(warehouseId, idempotencyKey, CycleCountSessionResponse.class).orElse(null);
    }

    private String uniqueSessionNumber() {
        for (int i = 0; i < 8; i++) {
            String candidate = documentNumberService.nextCycleCountNumber();
            if (!cycleCountSessionRepository.existsBySessionNumber(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("Unable to allocate a unique cycle count number");
    }
}
