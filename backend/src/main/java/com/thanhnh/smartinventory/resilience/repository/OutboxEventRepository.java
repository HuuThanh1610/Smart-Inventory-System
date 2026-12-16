package com.thanhnh.smartinventory.resilience.repository;

import com.thanhnh.smartinventory.resilience.domain.OutboxEvent;
import com.thanhnh.smartinventory.resilience.domain.OutboxEventType;
import com.thanhnh.smartinventory.resilience.domain.OutboxStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface OutboxEventRepository extends JpaRepository<OutboxEvent, UUID> {

    @Query(value = """
            SELECT *
            FROM outbox_events
            WHERE status = 'PENDING'
              AND next_retry_at <= NOW()
            ORDER BY created_at ASC
            LIMIT :batchSize
            FOR UPDATE SKIP LOCKED
            """, nativeQuery = true)
    List<OutboxEvent> lockPendingBatch(@Param("batchSize") int batchSize);

    @Query("""
            select e from OutboxEvent e
            where (:status is null or e.status = :status)
              and (:eventType is null or e.eventType = :eventType)
            """)
    Page<OutboxEvent> search(
            @Param("status") OutboxStatus status,
            @Param("eventType") OutboxEventType eventType,
            Pageable pageable
    );

    long countByStatus(OutboxStatus status);

    @Query("select e.status, count(e) from OutboxEvent e group by e.status")
    List<Object[]> countGroupedByStatus();

    List<OutboxEvent> findByStatus(OutboxStatus status);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update OutboxEvent e
               set e.status = com.thanhnh.smartinventory.resilience.domain.OutboxStatus.PENDING,
                   e.retryCount = 0,
                   e.nextRetryAt = :now,
                   e.lastError = null,
                   e.processedAt = null
             where e.status = com.thanhnh.smartinventory.resilience.domain.OutboxStatus.DEAD
            """)
    int replayAllDead(@Param("now") Instant now);
}
