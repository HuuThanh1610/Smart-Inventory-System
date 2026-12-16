package com.thanhnh.smartinventory.resilience.service;

import com.thanhnh.smartinventory.resilience.domain.OutboxEvent;
import com.thanhnh.smartinventory.resilience.domain.OutboxTargetChannel;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import io.github.resilience4j.circuitbreaker.CircuitBreakerRegistry;
import io.github.resilience4j.timelimiter.TimeLimiter;
import io.github.resilience4j.timelimiter.TimeLimiterRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;

import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.ScheduledExecutorService;

@Service
public class ExternalIntegrationGateway {

    private static final Logger log = LoggerFactory.getLogger(ExternalIntegrationGateway.class);

    private final FaultInjectionService faultInjectionService;
    private final CircuitBreakerRegistry circuitBreakerRegistry;
    private final TimeLimiterRegistry timeLimiterRegistry;
    private final ScheduledExecutorService outboxTimeLimiterExecutor;
    private final ExecutorService outboxDispatchExecutor;

    public ExternalIntegrationGateway(
            FaultInjectionService faultInjectionService,
            CircuitBreakerRegistry circuitBreakerRegistry,
            TimeLimiterRegistry timeLimiterRegistry,
            @Qualifier("outboxTimeLimiterExecutor") ScheduledExecutorService outboxTimeLimiterExecutor,
            @Qualifier("outboxDispatchExecutor") ExecutorService outboxDispatchExecutor
    ) {
        this.faultInjectionService = faultInjectionService;
        this.circuitBreakerRegistry = circuitBreakerRegistry;
        this.timeLimiterRegistry = timeLimiterRegistry;
        this.outboxTimeLimiterExecutor = outboxTimeLimiterExecutor;
        this.outboxDispatchExecutor = outboxDispatchExecutor;
    }

    public void dispatch(OutboxEvent event) {
        String partner = event.getTargetChannel() == OutboxTargetChannel.CARRIER_WEBHOOK
                ? FaultInjectionService.CARRIER_WEBHOOK
                : FaultInjectionService.ECOMMERCE_SYNC;
        CircuitBreaker circuitBreaker = circuitBreakerRegistry.circuitBreaker(partner);
        TimeLimiter timeLimiter = timeLimiterRegistry.timeLimiter(partner);
        circuitBreaker.executeSupplier(() -> {
            try {
                timeLimiter.executeCompletionStage(
                        outboxTimeLimiterExecutor,
                        () -> CompletableFuture.runAsync(() -> invoke(partner, event), outboxDispatchExecutor)
                ).toCompletableFuture().join();
                return null;
            } catch (Exception ex) {
                throw unwrap(ex);
            }
        });
    }

    private RuntimeException unwrap(Throwable ex) {
        Throwable current = ex;
        if (current instanceof java.util.concurrent.CompletionException && current.getCause() != null) {
            current = current.getCause();
        }
        if (current instanceof RuntimeException runtime) {
            return runtime;
        }
        return new IllegalStateException(current.getMessage(), current);
    }

    private void invoke(String partner, OutboxEvent event) {
        faultInjectionService.apply(partner);
        log.info(
                "Dispatched outbox event id={} type={} channel={} correlationId={}",
                event.getId(),
                event.getEventType(),
                event.getTargetChannel(),
                event.getCorrelationId()
        );
    }
}
