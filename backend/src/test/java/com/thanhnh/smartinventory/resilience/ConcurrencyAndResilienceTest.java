package com.thanhnh.smartinventory.resilience;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.thanhnh.smartinventory.resilience.service.OutboxRelayWorker;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ConcurrencyAndResilienceTest {

    private static final UUID HCM = UUID.fromString("33333333-3333-3333-3333-333333333333");
    private static final UUID HCM_STORAGE_A = UUID.fromString("66666666-6666-6666-6666-666666666662");
    private static final UUID STRESS_PRODUCT = UUID.fromString("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1");
    private static final UUID SHIP_PRODUCT = UUID.fromString("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2");

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private OutboxRelayWorker outboxRelayWorker;

    private String adminToken;
    private String managerToken;

    @BeforeAll
    void login() throws Exception {
        adminToken = token("admin", "Admin@123");
        managerToken = token("manager_hcm", "Manager@123");
        ensureProduct(STRESS_PRODUCT, "SKU-STRESS-5", "8930000000091", "Stress allocation SKU");
        ensureProduct(SHIP_PRODUCT, "SKU-STRESS-SHIP", "8930000000092", "Stress shipment SKU");
    }

    @Test
    void concurrentAllocationDoesNotOversell() throws Exception {
        clearProductStock(STRESS_PRODUCT);
        seedStock(HCM, HCM_STORAGE_A, STRESS_PRODUCT, 5);

        List<String> orderIds = new ArrayList<>();
        for (int i = 0; i < 25; i++) {
            JsonNode created = body(exchange(adminToken, HCM, HttpMethod.POST, "/api/v1/sales-orders", Map.of(
                    "channel", "MANUAL",
                    "customerName", "Stress Customer " + i,
                    "items", List.of(Map.of("productId", STRESS_PRODUCT.toString(), "orderedQty", 1))
            ), null));
            assertEquals("DRAFT", created.path("data").path("status").asText());
            orderIds.add(created.path("data").path("id").asText());
        }

        ExecutorService pool = Executors.newFixedThreadPool(25);
        CountDownLatch ready = new CountDownLatch(25);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger allocated = new AtomicInteger();
        AtomicInteger rejected = new AtomicInteger();
        AtomicInteger unexpected = new AtomicInteger();
        List<Future<?>> futures = new ArrayList<>();
        try {
            for (String orderId : orderIds) {
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    start.await();
                    ResponseEntity<String> response = exchange(
                            adminToken,
                            HCM,
                            HttpMethod.POST,
                            "/api/v1/sales-orders/" + orderId + "/confirm",
                            null,
                            null
                    );
                    if (response.getStatusCode() == HttpStatus.OK) {
                        JsonNode payload = objectMapper.readTree(response.getBody());
                        if ("ALLOCATED".equals(payload.path("data").path("status").asText())) {
                            allocated.incrementAndGet();
                        } else {
                            unexpected.incrementAndGet();
                        }
                    } else if (response.getStatusCode() == HttpStatus.BAD_REQUEST) {
                        rejected.incrementAndGet();
                    } else {
                        unexpected.incrementAndGet();
                    }
                    return null;
                }));
            }
            assertTrue(ready.await(10, TimeUnit.SECONDS));
            start.countDown();
            for (Future<?> future : futures) {
                future.get(60, TimeUnit.SECONDS);
            }
        } finally {
            pool.shutdownNow();
        }

        assertEquals(0, unexpected.get(), "No deadlock or 5xx is allowed during concurrent allocate");
        assertEquals(5, allocated.get());
        assertEquals(20, rejected.get());
        assertEquals(0.0, available(HCM, HCM_STORAGE_A, STRESS_PRODUCT), 0.001);
        assertEquals(5.0, allocatedQty(HCM, HCM_STORAGE_A, STRESS_PRODUCT), 0.001);
        assertEquals(5.0, onHand(HCM, HCM_STORAGE_A, STRESS_PRODUCT), 0.001);
    }

    @Test
    void outboxCircuitBreakerDlqAndReplayFlow() throws Exception {
        jdbcTemplate.update("delete from outbox_events");
        resetPartner("carrierWebhook");
        updateFaultInjection("carrierWebhook", true, 100, 0);

        String shipmentId = shipPackedOrder();
        assertEquals(1, count(
                "select count(*) from outbox_events where aggregate_id = ?::uuid and status = 'PENDING'",
                shipmentId
        ));
        ResponseEntity<String> shipResponse = exchange(
                adminToken, HCM, HttpMethod.GET, "/api/v1/system/resilience/outbox?status=PENDING", null, null);
        assertTrue(shipResponse.getStatusCode().is2xxSuccessful());

        OutboxDrain drain = drainUntilDead(shipmentId, 12);
        assertTrue(drain.dead, "Event must land in DLQ after max retries");
        assertEquals("DEAD", eventStatus(shipmentId));
        assertEquals("OPEN", circuitState("carrierWebhook"));

        updateFaultInjection("carrierWebhook", false, 0, 0);
        resetPartner("carrierWebhook");
        body(exchange(adminToken, HCM, HttpMethod.POST,
                "/api/v1/system/resilience/outbox/" + drain.eventId + "/replay", null, null));
        outboxRelayWorker.processBatch();
        assertEquals("PUBLISHED", eventStatus(shipmentId));
        assertEquals("CLOSED", circuitState("carrierWebhook"));
    }

    @Test
    void correlationIdIsAlwaysReturnedAndManagerCannotReadResilience() throws Exception {
        HttpHeaders headers = new HttpHeaders();
        headers.set("X-Request-Id", "req-phase7-fixed");
        ResponseEntity<String> health = restTemplate.exchange(
                "/api/v1/health",
                HttpMethod.GET,
                new HttpEntity<>(headers),
                String.class
        );
        assertEquals(HttpStatus.OK, health.getStatusCode());
        assertEquals("req-phase7-fixed", health.getHeaders().getFirst("X-Request-Id"));

        ResponseEntity<String> generated = restTemplate.getForEntity("/api/v1/health", String.class);
        assertNotNull(generated.getHeaders().getFirst("X-Request-Id"));
        assertFalse(generated.getHeaders().getFirst("X-Request-Id").isBlank());

        ResponseEntity<String> forbidden = exchange(
                managerToken, HCM, HttpMethod.GET, "/api/v1/system/resilience/status", null, null);
        assertEquals(HttpStatus.FORBIDDEN, forbidden.getStatusCode());
        assertNotNull(forbidden.getHeaders().getFirst("X-Request-Id"));
    }

    private String shipPackedOrder() throws Exception {
        clearProductStock(SHIP_PRODUCT);
        seedStock(HCM, HCM_STORAGE_A, SHIP_PRODUCT, 2);
        JsonNode created = body(exchange(adminToken, HCM, HttpMethod.POST, "/api/v1/sales-orders", Map.of(
                "channel", "SHOPEE",
                "customerName", "Carrier Demo",
                "items", List.of(Map.of("productId", SHIP_PRODUCT.toString(), "orderedQty", 1))
        ), null));
        String soId = created.path("data").path("id").asText();
        JsonNode allocated = body(exchange(adminToken, HCM, HttpMethod.POST,
                "/api/v1/sales-orders/" + soId + "/confirm", null, null));
        String pickListId = allocated.path("data").path("pickList").path("id").asText();
        body(exchange(adminToken, HCM, HttpMethod.POST, "/api/v1/pick-lists/" + pickListId + "/complete", Map.of(),
                "pick-" + UUID.randomUUID()));
        JsonNode started = body(exchange(adminToken, HCM, HttpMethod.POST, "/api/v1/pack-orders/start",
                Map.of("salesOrderId", soId), null));
        String packId = started.path("data").path("id").asText();
        body(exchange(adminToken, HCM, HttpMethod.POST, "/api/v1/pack-orders/" + packId + "/scan",
                Map.of("barcodeOrSku", "SKU-STRESS-SHIP", "quantity", 1), null));
        body(exchange(adminToken, HCM, HttpMethod.POST, "/api/v1/pack-orders/" + packId + "/complete", null, null));
        JsonNode shipped = body(exchange(adminToken, HCM, HttpMethod.POST, "/api/v1/shipments", Map.of(
                "salesOrderId", soId,
                "carrier", "GHN",
                "trackingNumber", "GHN-RES-" + UUID.randomUUID()
        ), "ship-" + UUID.randomUUID()));
        assertEquals("SHIPPED", shipped.path("data").path("status").asText());
        return shipped.path("data").path("id").asText();
    }

    private OutboxDrain drainUntilDead(String shipmentId, int maxRounds) {
        String eventId = jdbcTemplate.queryForObject(
                "select id::text from outbox_events where aggregate_id = ?::uuid",
                String.class,
                UUID.fromString(shipmentId)
        );
        boolean dead = false;
        for (int i = 0; i < maxRounds; i++) {
            jdbcTemplate.update("update outbox_events set next_retry_at = now() where id = ?::uuid", eventId);
            outboxRelayWorker.processBatch();
            String status = eventStatus(shipmentId);
            if ("DEAD".equals(status)) {
                dead = true;
                break;
            }
        }
        return new OutboxDrain(eventId, dead);
    }

    private String eventStatus(String shipmentId) {
        return jdbcTemplate.queryForObject(
                "select status from outbox_events where aggregate_id = ?::uuid",
                String.class,
                UUID.fromString(shipmentId)
        );
    }

    private String circuitState(String partner) throws Exception {
        JsonNode status = body(exchange(adminToken, HCM, HttpMethod.GET, "/api/v1/system/resilience/status", null, null));
        for (JsonNode breaker : status.path("data").path("circuitBreakers")) {
            if (partner.equals(breaker.path("name").asText())) {
                return breaker.path("state").asText();
            }
        }
        throw new IllegalStateException("Circuit breaker not found: " + partner);
    }

    private void updateFaultInjection(String partner, boolean enabled, int failureRate, int delayMs) throws Exception {
        body(exchange(adminToken, HCM, HttpMethod.PUT, "/api/v1/system/resilience/fault-injection", Map.of(
                "partner", partner,
                "enabled", enabled,
                "failureRate", failureRate,
                "delayMs", delayMs
        ), null));
    }

    private void resetPartner(String partner) throws Exception {
        body(exchange(adminToken, HCM, HttpMethod.POST,
                "/api/v1/system/resilience/circuit-breakers/" + partner + "/reset", null, null));
    }

    private void ensureProduct(UUID id, String sku, String barcode, String name) {
        Integer existing = jdbcTemplate.queryForObject(
                "select count(*) from products where id = ?", Integer.class, id);
        if (existing != null && existing > 0) {
            return;
        }
        jdbcTemplate.update(
                """
                insert into products (
                    id, sku, barcode, name, unit_of_measure, tracking_type, min_stock_level, status, created_by, updated_by
                ) values (?, ?, ?, ?, 'PCS', 'NONE', 0, 'ACTIVE', 'test', 'test')
                """,
                id, sku, barcode, name
        );
    }

    private void clearProductStock(UUID productId) {
        jdbcTemplate.update("delete from inventory_stocks where product_id = ?", productId);
    }

    private void seedStock(UUID warehouseId, UUID locationId, UUID productId, double qty) {
        jdbcTemplate.update(
                "delete from inventory_stocks where warehouse_id = ? and location_id = ? and product_id = ?",
                warehouseId, locationId, productId
        );
        jdbcTemplate.update(
                """
                insert into inventory_stocks (
                    warehouse_id, location_id, product_id, batch_id,
                    quantity_on_hand, quantity_allocated, quantity_available, version, created_by, updated_by
                ) values (?, ?, ?, null, ?, 0, ?, 0, 'test', 'test')
                """,
                warehouseId, locationId, productId, qty, qty
        );
    }

    private double onHand(UUID warehouseId, UUID locationId, UUID productId) {
        return number("""
                select coalesce(sum(quantity_on_hand), 0)
                from inventory_stocks
                where warehouse_id = ? and location_id = ? and product_id = ?
                """, warehouseId, locationId, productId);
    }

    private double available(UUID warehouseId, UUID locationId, UUID productId) {
        return number("""
                select coalesce(sum(quantity_available), 0)
                from inventory_stocks
                where warehouse_id = ? and location_id = ? and product_id = ?
                """, warehouseId, locationId, productId);
    }

    private double allocatedQty(UUID warehouseId, UUID locationId, UUID productId) {
        return number("""
                select coalesce(sum(quantity_allocated), 0)
                from inventory_stocks
                where warehouse_id = ? and location_id = ? and product_id = ?
                """, warehouseId, locationId, productId);
    }

    private double number(String sql, Object... args) {
        Double value = jdbcTemplate.queryForObject(sql, Double.class, args);
        return value == null ? 0.0 : value;
    }

    private int count(String sql, Object... args) {
        Integer value = jdbcTemplate.queryForObject(sql, Integer.class, args);
        return value == null ? 0 : value;
    }

    private String token(String username, String password) throws Exception {
        ResponseEntity<String> response = restTemplate.postForEntity(
                "/api/v1/auth/login",
                Map.of("username", username, "password", password),
                String.class
        );
        assertEquals(HttpStatus.OK, response.getStatusCode());
        return objectMapper.readTree(response.getBody()).path("data").path("accessToken").asText();
    }

    private ResponseEntity<String> exchange(
            String token,
            UUID warehouseId,
            HttpMethod method,
            String path,
            Object payload,
            String idempotencyKey
    ) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        headers.set("X-Warehouse-Id", warehouseId.toString());
        headers.setContentType(MediaType.APPLICATION_JSON);
        if (idempotencyKey != null) {
            headers.set("Idempotency-Key", idempotencyKey);
        }
        return restTemplate.exchange(path, method, new HttpEntity<>(payload, headers), String.class);
    }

    private JsonNode body(ResponseEntity<String> response) throws Exception {
        assertTrue(response.getStatusCode().is2xxSuccessful(), () -> response.getBody());
        return objectMapper.readTree(response.getBody());
    }

    private record OutboxDrain(String eventId, boolean dead) {
    }
}
