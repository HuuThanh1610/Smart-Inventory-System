package com.thanhnh.smartinventory.resilience.service;

import com.thanhnh.smartinventory.resilience.config.OutboxProperties;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class OutboxRelayScheduler {

    private final OutboxRelayWorker outboxRelayWorker;
    private final OutboxProperties outboxProperties;

    public OutboxRelayScheduler(OutboxRelayWorker outboxRelayWorker, OutboxProperties outboxProperties) {
        this.outboxRelayWorker = outboxRelayWorker;
        this.outboxProperties = outboxProperties;
    }

    @Scheduled(fixedDelayString = "${fastkho.outbox.poll-interval-ms:2000}")
    public void scheduledPoll() {
        if (!outboxProperties.isSchedulerEnabled()) {
            return;
        }
        outboxRelayWorker.processBatch();
    }
}
