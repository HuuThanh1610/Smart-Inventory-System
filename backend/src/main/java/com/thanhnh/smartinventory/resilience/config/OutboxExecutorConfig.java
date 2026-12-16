package com.thanhnh.smartinventory.resilience.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;

@Configuration
public class OutboxExecutorConfig {

    @Bean(name = "outboxTimeLimiterExecutor", destroyMethod = "shutdownNow")
    public ScheduledExecutorService outboxTimeLimiterExecutor() {
        return Executors.newScheduledThreadPool(4, runnable -> {
            Thread thread = new Thread(runnable, "outbox-timelimiter");
            thread.setDaemon(true);
            return thread;
        });
    }

    @Bean(name = "outboxDispatchExecutor", destroyMethod = "shutdownNow")
    public ExecutorService outboxDispatchExecutor() {
        return Executors.newFixedThreadPool(8, runnable -> {
            Thread thread = new Thread(runnable, "outbox-dispatch");
            thread.setDaemon(true);
            return thread;
        });
    }
}
