package com.thanhnh.smartinventory.resilience.service;

import com.thanhnh.smartinventory.common.exception.BadRequestException;
import com.thanhnh.smartinventory.resilience.dto.FaultInjectionConfig;
import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ThreadLocalRandom;

@Service
public class FaultInjectionService {

    public static final String ECOMMERCE_SYNC = "ecommerceSync";
    public static final String CARRIER_WEBHOOK = "carrierWebhook";

    private final ConcurrentHashMap<String, FaultInjectionConfig> configs = new ConcurrentHashMap<>();

    public FaultInjectionService() {
        configs.put(ECOMMERCE_SYNC, FaultInjectionConfig.disabled());
        configs.put(CARRIER_WEBHOOK, FaultInjectionConfig.disabled());
    }

    public Map<String, FaultInjectionConfig> snapshot() {
        return Map.of(
                ECOMMERCE_SYNC, get(ECOMMERCE_SYNC),
                CARRIER_WEBHOOK, get(CARRIER_WEBHOOK)
        );
    }

    public FaultInjectionConfig get(String partner) {
        return configs.getOrDefault(normalize(partner), FaultInjectionConfig.disabled());
    }

    public FaultInjectionConfig update(String partner, FaultInjectionConfig config) {
        String key = normalize(partner);
        FaultInjectionConfig next = config == null ? FaultInjectionConfig.disabled() : config.normalized();
        configs.put(key, next);
        return next;
    }

    public void apply(String partner) {
        FaultInjectionConfig config = get(partner);
        if (!config.enabled()) {
            return;
        }
        if (config.delayMs() > 0) {
            try {
                Thread.sleep(config.delayMs());
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException("Fault injection delay interrupted", ex);
            }
        }
        if (config.failureRate() > 0 && ThreadLocalRandom.current().nextInt(100) < config.failureRate()) {
            throw new IllegalStateException("Fault injection failed " + partner);
        }
    }

    public String normalize(String partner) {
        if (partner == null || partner.isBlank()) {
            throw new BadRequestException("Partner is required");
        }
        String key = partner.trim();
        if (ECOMMERCE_SYNC.equalsIgnoreCase(key) || "ECOMMERCE_SYNC".equalsIgnoreCase(key)) {
            return ECOMMERCE_SYNC;
        }
        if (CARRIER_WEBHOOK.equalsIgnoreCase(key) || "CARRIER_WEBHOOK".equalsIgnoreCase(key)) {
            return CARRIER_WEBHOOK;
        }
        throw new BadRequestException("Unknown partner: " + partner);
    }
}
