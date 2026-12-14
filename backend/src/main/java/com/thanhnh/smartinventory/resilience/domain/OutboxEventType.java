package com.thanhnh.smartinventory.resilience.domain;

public enum OutboxEventType {
    INVENTORY_SYNC_REQUIRED,
    SHIPMENT_DISPATCHED,
    RETURN_COMPLETED
}
