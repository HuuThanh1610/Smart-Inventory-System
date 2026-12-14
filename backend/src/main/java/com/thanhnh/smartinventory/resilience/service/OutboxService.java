package com.thanhnh.smartinventory.resilience.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.thanhnh.smartinventory.common.config.CorrelationIdFilter;
import com.thanhnh.smartinventory.resilience.config.OutboxProperties;
import com.thanhnh.smartinventory.resilience.domain.OutboxAggregateType;
import com.thanhnh.smartinventory.resilience.domain.OutboxEvent;
import com.thanhnh.smartinventory.resilience.domain.OutboxEventType;
import com.thanhnh.smartinventory.resilience.domain.OutboxStatus;
import com.thanhnh.smartinventory.resilience.domain.OutboxTargetChannel;
import com.thanhnh.smartinventory.resilience.repository.OutboxEventRepository;
import org.slf4j.MDC;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Service
public class OutboxService {

    private final OutboxEventRepository outboxEventRepository;
    private final OutboxProperties outboxProperties;
    private final ObjectMapper objectMapper;

    public OutboxService(
            OutboxEventRepository outboxEventRepository,
            OutboxProperties outboxProperties,
            ObjectMapper objectMapper
    ) {
        this.outboxEventRepository = outboxEventRepository;
        this.outboxProperties = outboxProperties;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public OutboxEvent publish(
            UUID warehouseId,
            OutboxAggregateType aggregateType,
            UUID aggregateId,
            OutboxEventType eventType,
            OutboxTargetChannel targetChannel,
            Map<String, Object> payload
    ) {
        OutboxEvent event = new OutboxEvent();
        event.setWarehouseId(warehouseId);
        event.setAggregateType(aggregateType);
        event.setAggregateId(aggregateId);
        event.setEventType(eventType);
        event.setTargetChannel(targetChannel);
        event.setPayload(writePayload(payload));
        event.setCorrelationId(MDC.get(CorrelationIdFilter.MDC_KEY));
        event.setStatus(OutboxStatus.PENDING);
        event.setRetryCount(0);
        event.setMaxRetries(outboxProperties.getMaxRetries());
        event.setNextRetryAt(Instant.now());
        event.setCreatedAt(Instant.now());
        return outboxEventRepository.save(event);
    }

    public void publishInventorySync(UUID warehouseId, OutboxAggregateType aggregateType, UUID aggregateId, Map<String, Object> extra) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("warehouseId", warehouseId);
        payload.put("aggregateType", aggregateType.name());
        payload.put("aggregateId", aggregateId);
        if (extra != null) {
            payload.putAll(extra);
        }
        publish(
                warehouseId,
                aggregateType,
                aggregateId,
                OutboxEventType.INVENTORY_SYNC_REQUIRED,
                OutboxTargetChannel.ECOMMERCE_SYNC,
                payload
        );
    }

    public void publishShipmentDispatched(UUID warehouseId, UUID shipmentId, Map<String, Object> extra) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("warehouseId", warehouseId);
        payload.put("shipmentId", shipmentId);
        if (extra != null) {
            payload.putAll(extra);
        }
        publish(
                warehouseId,
                OutboxAggregateType.SHIPMENT,
                shipmentId,
                OutboxEventType.SHIPMENT_DISPATCHED,
                OutboxTargetChannel.CARRIER_WEBHOOK,
                payload
        );
    }

    public void publishReturnCompleted(UUID warehouseId, UUID returnOrderId, Map<String, Object> extra) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("warehouseId", warehouseId);
        payload.put("returnOrderId", returnOrderId);
        if (extra != null) {
            payload.putAll(extra);
        }
        publish(
                warehouseId,
                OutboxAggregateType.RETURN_ORDER,
                returnOrderId,
                OutboxEventType.RETURN_COMPLETED,
                OutboxTargetChannel.ECOMMERCE_SYNC,
                payload
        );
        publishInventorySync(warehouseId, OutboxAggregateType.RETURN_ORDER, returnOrderId, extra);
    }

    private String writePayload(Map<String, Object> payload) {
        try {
            return objectMapper.writeValueAsString(payload == null ? Map.of() : payload);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Unable to serialize outbox payload", ex);
        }
    }
}
