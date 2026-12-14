package com.thanhnh.smartinventory.resilience.service;

import com.thanhnh.smartinventory.resilience.config.OutboxProperties;
import com.thanhnh.smartinventory.resilience.domain.OutboxEvent;
import com.thanhnh.smartinventory.resilience.domain.OutboxStatus;
import com.thanhnh.smartinventory.resilience.dto.OutboxProcessResult;
import com.thanhnh.smartinventory.resilience.metrics.OutboxMetrics;
import com.thanhnh.smartinventory.resilience.repository.OutboxEventRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

@Service
public class OutboxRelayWorker {

    private static final Logger log = LoggerFactory.getLogger(OutboxRelayWorker.class);
    private static final int MAX_ERROR_LENGTH = 1000;

    private final OutboxEventRepository outboxEventRepository;
    private final ExternalIntegrationGateway externalIntegrationGateway;
    private final OutboxProperties outboxProperties;
    private final OutboxMetrics outboxMetrics;

    public OutboxRelayWorker(
            OutboxEventRepository outboxEventRepository,
            ExternalIntegrationGateway externalIntegrationGateway,
            OutboxProperties outboxProperties,
            OutboxMetrics outboxMetrics
    ) {
        this.outboxEventRepository = outboxEventRepository;
        this.externalIntegrationGateway = externalIntegrationGateway;
        this.outboxProperties = outboxProperties;
        this.outboxMetrics = outboxMetrics;
    }

    @Transactional
    public int replayAllDead() {
        return outboxEventRepository.replayAllDead(Instant.now());
    }

    @Transactional
    public OutboxProcessResult processBatch() {
        List<OutboxEvent> claimed = outboxEventRepository.lockPendingBatch(outboxProperties.getBatchSize());
        int published = 0;
        int retried = 0;
        int dead = 0;
        for (OutboxEvent event : claimed) {
            event.setStatus(OutboxStatus.PROCESSING);
            try {
                externalIntegrationGateway.dispatch(event);
                event.setStatus(OutboxStatus.PUBLISHED);
                event.setProcessedAt(Instant.now());
                event.setLastError(null);
                outboxMetrics.markPublished();
                published++;
            } catch (Exception ex) {
                outboxMetrics.markFailed();
                event.setRetryCount(event.getRetryCount() + 1);
                event.setLastError(truncate(rootMessage(ex)));
                if (event.getRetryCount() >= event.getMaxRetries()) {
                    event.setStatus(OutboxStatus.DEAD);
                    dead++;
                    log.warn(
                            "Outbox event {} moved to DLQ after {} retries: {}",
                            event.getId(),
                            event.getRetryCount(),
                            event.getLastError()
                    );
                } else {
                    event.setStatus(OutboxStatus.PENDING);
                    event.setNextRetryAt(nextRetryAt(event.getRetryCount()));
                    retried++;
                }
            }
            outboxEventRepository.save(event);
        }
        return new OutboxProcessResult(claimed.size(), published, retried, dead);
    }

    Instant nextRetryAt(int retryCount) {
        int exponent = Math.max(0, retryCount - 1);
        long delaySeconds = (long) outboxProperties.getBaseDelaySeconds() * (1L << exponent);
        return Instant.now().plus(Duration.ofSeconds(delaySeconds));
    }

    private String rootMessage(Throwable ex) {
        Throwable current = ex;
        while (current.getCause() != null && current.getCause() != current) {
            current = current.getCause();
        }
        String message = current.getMessage();
        if (message == null || message.isBlank()) {
            return current.getClass().getSimpleName();
        }
        return current.getClass().getSimpleName() + ": " + message;
    }

    private String truncate(String value) {
        if (value == null) {
            return null;
        }
        return value.length() <= MAX_ERROR_LENGTH ? value : value.substring(0, MAX_ERROR_LENGTH);
    }
}
