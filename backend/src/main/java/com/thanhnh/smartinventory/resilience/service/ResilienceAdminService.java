package com.thanhnh.smartinventory.resilience.service;

import com.thanhnh.smartinventory.common.api.PageResponse;
import com.thanhnh.smartinventory.common.exception.BadRequestException;
import com.thanhnh.smartinventory.common.exception.ResourceNotFoundException;
import com.thanhnh.smartinventory.resilience.domain.OutboxEvent;
import com.thanhnh.smartinventory.resilience.domain.OutboxEventType;
import com.thanhnh.smartinventory.resilience.domain.OutboxStatus;
import com.thanhnh.smartinventory.resilience.dto.CircuitBreakerStatusResponse;
import com.thanhnh.smartinventory.resilience.dto.FaultInjectionConfig;
import com.thanhnh.smartinventory.resilience.dto.FaultInjectionUpdateRequest;
import com.thanhnh.smartinventory.resilience.dto.OutboxEventResponse;
import com.thanhnh.smartinventory.resilience.dto.OutboxProcessResult;
import com.thanhnh.smartinventory.resilience.dto.ResilienceStatusResponse;
import com.thanhnh.smartinventory.resilience.repository.OutboxEventRepository;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import io.github.resilience4j.circuitbreaker.CircuitBreakerRegistry;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class ResilienceAdminService {

    private final CircuitBreakerRegistry circuitBreakerRegistry;
    private final FaultInjectionService faultInjectionService;
    private final OutboxEventRepository outboxEventRepository;
    private final OutboxRelayWorker outboxRelayWorker;

    public ResilienceAdminService(
            CircuitBreakerRegistry circuitBreakerRegistry,
            FaultInjectionService faultInjectionService,
            OutboxEventRepository outboxEventRepository,
            OutboxRelayWorker outboxRelayWorker
    ) {
        this.circuitBreakerRegistry = circuitBreakerRegistry;
        this.faultInjectionService = faultInjectionService;
        this.outboxEventRepository = outboxEventRepository;
        this.outboxRelayWorker = outboxRelayWorker;
    }

    public ResilienceStatusResponse status() {
        List<CircuitBreakerStatusResponse> breakers = List.of(
                toStatus(circuitBreakerRegistry.circuitBreaker(FaultInjectionService.ECOMMERCE_SYNC)),
                toStatus(circuitBreakerRegistry.circuitBreaker(FaultInjectionService.CARRIER_WEBHOOK))
        );
        Map<String, Long> outboxCounts = new java.util.LinkedHashMap<>();
        for (OutboxStatus status : OutboxStatus.values()) {
            outboxCounts.put(status.name(), 0L);
        }
        for (Object[] row : outboxEventRepository.countGroupedByStatus()) {
            OutboxStatus status = (OutboxStatus) row[0];
            outboxCounts.put(status.name(), (Long) row[1]);
        }
        return new ResilienceStatusResponse(breakers, outboxCounts, faultInjectionService.snapshot());
    }

    public FaultInjectionConfig updateFaultInjection(FaultInjectionUpdateRequest request) {
        return faultInjectionService.update(
                request.partner(),
                new FaultInjectionConfig(
                        Boolean.TRUE.equals(request.enabled()),
                        request.failureRate() == null ? 0 : request.failureRate(),
                        request.delayMs() == null ? 0 : request.delayMs()
                )
        );
    }

    public CircuitBreakerStatusResponse resetCircuitBreaker(String name) {
        String partner = faultInjectionService.normalize(name);
        CircuitBreaker breaker = circuitBreakerRegistry.circuitBreaker(partner);
        breaker.reset();
        return toStatus(breaker);
    }

    public PageResponse<OutboxEventResponse> searchOutbox(OutboxStatus status, OutboxEventType eventType, Pageable pageable) {
        return PageResponse.of(outboxEventRepository.search(status, eventType, pageable).map(OutboxEventResponse::from));
    }

    @Transactional
    public OutboxEventResponse replay(UUID id) {
        OutboxEvent event = outboxEventRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Outbox event not found"));
        if (event.getStatus() != OutboxStatus.DEAD && event.getStatus() != OutboxStatus.PENDING) {
            throw new BadRequestException("Only DEAD or PENDING outbox events can be replayed");
        }
        resetForReplay(event);
        return OutboxEventResponse.from(outboxEventRepository.save(event));
    }

    public OutboxProcessResult replayAllDead() {
        int replayed = outboxRelayWorker.replayAllDead();
        if (replayed == 0) {
            return new OutboxProcessResult(0, 0, 0, 0);
        }
        return outboxRelayWorker.processBatch();
    }

    public OutboxProcessResult processNow() {
        return outboxRelayWorker.processBatch();
    }

    private void resetForReplay(OutboxEvent event) {
        event.setStatus(OutboxStatus.PENDING);
        event.setRetryCount(0);
        event.setNextRetryAt(Instant.now());
        event.setLastError(null);
        event.setProcessedAt(null);
    }

    private CircuitBreakerStatusResponse toStatus(CircuitBreaker breaker) {
        CircuitBreaker.Metrics metrics = breaker.getMetrics();
        return new CircuitBreakerStatusResponse(
                breaker.getName(),
                breaker.getState().name(),
                metrics.getFailureRate(),
                metrics.getNumberOfBufferedCalls(),
                metrics.getNumberOfFailedCalls(),
                metrics.getNumberOfSuccessfulCalls(),
                metrics.getNumberOfNotPermittedCalls()
        );
    }
}
