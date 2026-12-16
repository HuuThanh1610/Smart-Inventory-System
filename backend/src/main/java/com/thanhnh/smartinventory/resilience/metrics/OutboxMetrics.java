package com.thanhnh.smartinventory.resilience.metrics;

import com.thanhnh.smartinventory.resilience.domain.OutboxStatus;
import com.thanhnh.smartinventory.resilience.repository.OutboxEventRepository;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import jakarta.annotation.PostConstruct;
import org.springframework.stereotype.Component;

@Component
public class OutboxMetrics {

    private final OutboxEventRepository outboxEventRepository;
    private final MeterRegistry meterRegistry;
    private Counter processedTotal;
    private Counter failedTotal;

    public OutboxMetrics(OutboxEventRepository outboxEventRepository, MeterRegistry meterRegistry) {
        this.outboxEventRepository = outboxEventRepository;
        this.meterRegistry = meterRegistry;
    }

    @PostConstruct
    void register() {
        meterRegistry.gauge("fastkho_outbox_events_pending", this, metrics -> metrics.count(OutboxStatus.PENDING));
        meterRegistry.gauge("fastkho_outbox_events_dead", this, metrics -> metrics.count(OutboxStatus.DEAD));
        processedTotal = Counter.builder("fastkho_outbox_processed_total")
                .description("Total outbox events published successfully")
                .register(meterRegistry);
        failedTotal = Counter.builder("fastkho_outbox_failed_total")
                .description("Total outbox dispatch failures including retries and DLQ")
                .register(meterRegistry);
    }

    public void markPublished() {
        processedTotal.increment();
    }

    public void markFailed() {
        failedTotal.increment();
    }

    private double count(OutboxStatus status) {
        try {
            return outboxEventRepository.countByStatus(status);
        } catch (RuntimeException ex) {
            return 0;
        }
    }
}
