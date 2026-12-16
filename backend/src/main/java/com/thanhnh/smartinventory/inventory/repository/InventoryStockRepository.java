package com.thanhnh.smartinventory.inventory.repository;

import com.thanhnh.smartinventory.inventory.domain.InventoryStock;
import com.thanhnh.smartinventory.inventory.dto.InventorySummaryResponse;
import com.thanhnh.smartinventory.inventory.dto.LowStockItemResponse;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface InventoryStockRepository extends JpaRepository<InventoryStock, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select s from InventoryStock s
            where s.warehouse.id = :warehouseId
              and s.location.id = :locationId
              and s.product.id = :productId
              and s.batch.id = :batchId
              and s.deletedAt is null
            """)
    Optional<InventoryStock> lockByBatch(
            @Param("warehouseId") UUID warehouseId,
            @Param("locationId") UUID locationId,
            @Param("productId") UUID productId,
            @Param("batchId") UUID batchId
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select s from InventoryStock s
            where s.warehouse.id = :warehouseId
              and s.location.id = :locationId
              and s.product.id = :productId
              and s.batch is null
              and s.deletedAt is null
            """)
    Optional<InventoryStock> lockWithoutBatch(
            @Param("warehouseId") UUID warehouseId,
            @Param("locationId") UUID locationId,
            @Param("productId") UUID productId
    );

    @Query("""
            select coalesce(sum(s.quantityOnHand), 0) from InventoryStock s
            where s.location.id = :locationId
              and s.deletedAt is null
            """)
    BigDecimal sumOnHandByLocation(@Param("locationId") UUID locationId);

    @Query("""
            select s from InventoryStock s
            join fetch s.location l
            join fetch l.zone z
            where s.warehouse.id = :warehouseId
              and s.product.id = :productId
              and s.deletedAt is null
              and s.quantityOnHand > 0
            """)
    List<InventoryStock> findOnHandByWarehouseAndProduct(
            @Param("warehouseId") UUID warehouseId,
            @Param("productId") UUID productId
    );

    @EntityGraph(attributePaths = {"warehouse", "location", "location.zone", "product", "batch"})
    @Query("""
            select s from InventoryStock s
            where s.warehouse.id = :warehouseId
              and s.deletedAt is null
              and s.quantityOnHand > 0
              and (:zoneId is null or s.location.zone.id = :zoneId)
            """)
    List<InventoryStock> findOnHandForCycleCount(
            @Param("warehouseId") UUID warehouseId,
            @Param("zoneId") UUID zoneId
    );

    @Query(value = """
            SELECT s.*
            FROM inventory_stocks s
            JOIN locations l ON l.id = s.location_id
            JOIN zones z ON z.id = l.zone_id
            LEFT JOIN batches b ON b.id = s.batch_id
            WHERE s.warehouse_id = :warehouseId
              AND s.product_id = :productId
              AND s.deleted_at IS NULL
              AND s.quantity_available > 0
              AND z.type = 'STORAGE'
            ORDER BY
              CASE WHEN b.id IS NULL OR b.expiry_date IS NULL THEN 1 ELSE 0 END,
              b.expiry_date ASC,
              s.created_at ASC,
              l.aisle ASC,
              l.rack ASC,
              l.shelf ASC,
              l.bin ASC
            FOR UPDATE OF s
            """, nativeQuery = true)
    List<InventoryStock> lockAvailableStorageByProduct(
            @Param("warehouseId") UUID warehouseId,
            @Param("productId") UUID productId
    );

    @Query("""
            select s from InventoryStock s
            where s.warehouse.id = :warehouseId
              and s.location.id = :locationId
              and s.product.id = :productId
              and ((:batchId is null and s.batch is null) or s.batch.id = :batchId)
              and s.deletedAt is null
            """)
    Optional<InventoryStock> findBucket(
            @Param("warehouseId") UUID warehouseId,
            @Param("locationId") UUID locationId,
            @Param("productId") UUID productId,
            @Param("batchId") UUID batchId
    );

    @EntityGraph(attributePaths = {"warehouse", "location", "location.zone", "product", "batch"})
    @Query("""
            select s from InventoryStock s
            where s.warehouse.id = :warehouseId
              and s.deletedAt is null
              and (:onlyAvailable = false or s.quantityOnHand > 0)
              and (:zoneId is null or s.location.zone.id = :zoneId)
              and (:locationId is null or s.location.id = :locationId)
              and (:batchNumber = '' or (s.batch is not null
                   and lower(s.batch.batchNumber) like concat('%', lower(:batchNumber), '%')))
              and (:keyword = ''
                   or lower(s.product.sku) like concat('%', lower(:keyword), '%')
                   or lower(s.product.name) like concat('%', lower(:keyword), '%'))
            """)
    Page<InventoryStock> searchStocks(
            @Param("warehouseId") UUID warehouseId,
            @Param("keyword") String keyword,
            @Param("zoneId") UUID zoneId,
            @Param("locationId") UUID locationId,
            @Param("batchNumber") String batchNumber,
            @Param("onlyAvailable") boolean onlyAvailable,
            Pageable pageable
    );

    @Query("""
            select new com.thanhnh.smartinventory.inventory.dto.InventorySummaryResponse(
                p.id,
                p.sku,
                p.name,
                p.unitOfMeasure,
                coalesce(sum(s.quantityOnHand), 0),
                coalesce(sum(s.quantityAllocated), 0),
                coalesce(sum(s.quantityAvailable), 0),
                p.minStockLevel,
                coalesce(sum(s.quantityAvailable), 0) <= p.minStockLevel
            )
            from Product p
            left join InventoryStock s
              on s.product = p
             and s.warehouse.id = :warehouseId
             and s.deletedAt is null
            where p.deletedAt is null
              and p.status = com.thanhnh.smartinventory.product.domain.ProductStatus.ACTIVE
              and (:keyword = ''
                   or lower(p.sku) like concat('%', lower(:keyword), '%')
                   or lower(p.name) like concat('%', lower(:keyword), '%'))
            group by p.id, p.sku, p.name, p.unitOfMeasure, p.minStockLevel
            order by p.sku
            """)
    Page<InventorySummaryResponse> summarizeByProduct(
            @Param("warehouseId") UUID warehouseId,
            @Param("keyword") String keyword,
            Pageable pageable
    );

    @Query("""
            select new com.thanhnh.smartinventory.inventory.dto.LowStockItemResponse(
                p.id,
                p.sku,
                p.name,
                p.unitOfMeasure,
                coalesce(sum(s.quantityAvailable), 0),
                p.minStockLevel
            )
            from Product p
            left join InventoryStock s
              on s.product = p
             and s.warehouse.id = :warehouseId
             and s.deletedAt is null
            where p.deletedAt is null
              and p.status = com.thanhnh.smartinventory.product.domain.ProductStatus.ACTIVE
            group by p.id, p.sku, p.name, p.unitOfMeasure, p.minStockLevel
            having coalesce(sum(s.quantityAvailable), 0) <= p.minStockLevel
            order by p.sku
            """)
    List<LowStockItemResponse> findLowStockItems(@Param("warehouseId") UUID warehouseId);

    @Query("""
            select b.id,
                   b.batchNumber,
                   p.id,
                   p.sku,
                   p.name,
                   b.expiryDate,
                   coalesce(sum(s.quantityOnHand), 0)
            from Batch b
            join b.product p
            join InventoryStock s on s.batch = b
            where s.warehouse.id = :warehouseId
              and s.deletedAt is null
              and b.deletedAt is null
              and b.expiryDate is not null
              and b.expiryDate <= :cutoff
              and s.quantityOnHand > 0
            group by b.id, b.batchNumber, p.id, p.sku, p.name, b.expiryDate
            having coalesce(sum(s.quantityOnHand), 0) > 0
            order by b.expiryDate
            """)
    List<Object[]> findExpiringBatchRows(
            @Param("warehouseId") UUID warehouseId,
            @Param("cutoff") LocalDate cutoff
    );

    @Query("""
            select count(distinct s.product.id)
            from InventoryStock s
            where s.warehouse.id = :warehouseId
              and s.deletedAt is null
              and s.quantityOnHand > 0
            """)
    long countSkusInStock(@Param("warehouseId") UUID warehouseId);

    @Query("""
            select coalesce(sum(s.quantityOnHand), 0),
                   coalesce(sum(s.quantityAvailable), 0),
                   coalesce(sum(s.quantityAllocated), 0)
            from InventoryStock s
            where s.warehouse.id = :warehouseId
              and s.deletedAt is null
            """)
    List<Object[]> sumQuantities(@Param("warehouseId") UUID warehouseId);

    @Query("""
            select coalesce(sum(s.quantityOnHand), 0)
            from InventoryStock s
            join s.location l
            join l.zone z
            where s.warehouse.id = :warehouseId
              and s.deletedAt is null
              and l.deletedAt is null
              and z.type = com.thanhnh.smartinventory.warehouse.domain.ZoneType.STORAGE
              and l.maxCapacity is not null
              and l.maxCapacity > 0
            """)
    BigDecimal sumStorageOnHand(@Param("warehouseId") UUID warehouseId);

    @Query("""
            select p.id, p.sku, p.name,
                   coalesce(sum(s.quantityOnHand), 0),
                   max(ship.createdAt)
            from Product p
            join InventoryStock s on s.product = p and s.warehouse.id = :warehouseId and s.deletedAt is null
            left join StockMovement ship
              on ship.product = p
             and ship.warehouse.id = :warehouseId
             and ship.movementType = com.thanhnh.smartinventory.inventory.domain.MovementType.SHIP
            where p.deletedAt is null
            group by p.id, p.sku, p.name
            having coalesce(sum(s.quantityOnHand), 0) > 0
               and (max(ship.createdAt) is null or max(ship.createdAt) < :cutoff)
            order by coalesce(sum(s.quantityOnHand), 0) desc, p.sku
            """)
    List<Object[]> findDeadStock(
            @Param("warehouseId") UUID warehouseId,
            @Param("cutoff") Instant cutoff,
            Pageable pageable
    );
}
