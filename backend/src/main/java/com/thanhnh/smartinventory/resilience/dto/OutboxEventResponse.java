package com.thanhnh.smartinventory.resilience.dto;

import com.thanhnh.smartinventory.resilience.domain.OutboxAggregateType;
import com.thanhnh.smartinventory.resilience.domain.OutboxEvent;
import com.thanhnh.smartinventory.resilience.domain.OutboxEventType;
import com.thanhnh.smartinventory.resilience.domain.OutboxStatus;
import com.thanhnh.smartinventory.resilience.domain.OutboxTargetChannel;

import java.time.Instant;
import java.util.UUID;

public record OutboxEventResponse(
        UUID id,
        UUID warehouseId,
        OutboxAggregateType aggregateType,
        UUID aggregateId,
        OutboxEventType eventType,
        OutboxTargetChannel targetChannel,
        String payload,
        String correlationId,
        OutboxStatus status,
        int retryCount,
        int maxRetries,
        Instant nextRetryAt,
        String lastError,
        Instant createdAt,
        Instant processedAt
) {
    public static OutboxEventResponse from(OutboxEvent event) {
        return new OutboxEventResponse(
                event.getId(),
                event.getWarehouseId(),
                event.getAggregateType(),
                event.getAggregateId(),
                event.getEventType(),
                event.getTargetChannel(),
                event.getPayload(),
                event.getCorrelationId(),
                event.getStatus(),
                event.getRetryCount(),
                event.getMaxRetries(),
                event.getNextRetryAt(),
                event.getLastError(),
                event.getCreatedAt(),
                event.getProcessedAt()
        );
    }
}
