CREATE TABLE outbox_events (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    warehouse_id    UUID REFERENCES warehouses (id),
    aggregate_type  VARCHAR(40)  NOT NULL,
    aggregate_id    UUID         NOT NULL,
    event_type      VARCHAR(80)  NOT NULL,
    target_channel  VARCHAR(40)  NOT NULL,
    payload         JSONB        NOT NULL,
    correlation_id  VARCHAR(80),
    status          VARCHAR(20)  NOT NULL DEFAULT 'PENDING',
    retry_count     INTEGER      NOT NULL DEFAULT 0,
    max_retries     INTEGER      NOT NULL DEFAULT 5,
    next_retry_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    last_error      TEXT,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    processed_at    TIMESTAMPTZ,
    CONSTRAINT chk_outbox_status CHECK (status IN ('PENDING', 'PROCESSING', 'PUBLISHED', 'DEAD')),
    CONSTRAINT chk_outbox_target_channel CHECK (target_channel IN ('ECOMMERCE_SYNC', 'CARRIER_WEBHOOK'))
);

CREATE INDEX idx_outbox_pending_poll
    ON outbox_events (next_retry_at, created_at)
    WHERE status = 'PENDING';

CREATE INDEX idx_outbox_status_created
    ON outbox_events (status, created_at DESC);
