# Deliverable 6: Monitoring & Alerting Dashboard Specification (D6)

**Project:** SAP Financial Analytics Integration Gateway  
**Document ID:** D6-SPEC-MONITORING-ALERTING-V1.0  
**Version:** 1.0.0  
**Status:** IMPLEMENTATION-READY  

---

## 1. Executive Summary & Observability Architecture

The **Monitoring, Logging, and Alerting Subsystem** provides full-stack observability across infrastructure, application containers, network adapters, data transformation pipelines, reconciliation engines, and Dead Letter Queues (DLQ).

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                        ENTERPRISE OBSERVABILITY ARCHITECTURE                           │
│                                                                                        │
│  ┌──────────────────────────────────────────────────────────────────────────────────┐  │
│  │                    SAP FINANCIAL ANALYTICS INTEGRATION GATEWAY                   │  │
│  │                                                                                  │  │
│  │   ┌────────────────────┐    ┌────────────────────┐    ┌─────────────────────┐    │  │
│  │   │ Prometheus Metrics │    │ Structured JSON Log│    │  Health & Probes    │    │  │
│  │   │ Exporter (:3000)   │    │ Engine (Pino/JSON) │    │  (/api/v1/health)   │    │  │
│  │   └─────────┬──────────┘    └─────────┬──────────┘    └──────────┬──────────┘    │  │
│  └─────────────┼─────────────────────────┼──────────────────────────┼───────────────┘  │
│                │ (Pull Scrape 15s)       │ (Fluentbit/Filebeat)     │ (K8s/Docker)     │
│                ▼                         ▼                          ▼                  │
│       ┌─────────────────┐       ┌─────────────────┐       ┌─────────────────┐          │
│       │   PROMETHEUS    │       │  ELASTICSEARCH  │       │ Container Check │          │
│       │ Metric Storage  │       │ Index & Storage │       │   Orchestrator  │          │
│       └────────┬────────┘       └────────┬────────┘       └─────────────────┘          │
│                │                         │                                             │
│                ▼                         ▼                                             │
│       ┌───────────────────────────────────────────┐                                    │
│       │            GRAFANA DASHBOARDS             │                                    │
│       │  - 12 Primary Panels                      │                                    │
│       │  - Thresholds, Heatmaps, Gauges, Tables   │                                    │
│       └─────────────────────┬─────────────────────┘                                    │
│                             │                                                          │
│              [Threshold Breach Detected]                                               │
│                             │                                                          │
│                             ▼                                                          │
│       ┌───────────────────────────────────────────┐                                    │
│       │            PAGERDUTY / ALERTING           │                                    │
│       │  - P1: SRE On-Call (Voice/Push, 15m SLA)  │                                    │
│       │  - P2: Data Steward / Platform (1h-2h SLA)│                                    │
│       │  - P3/P4: Slack / Daily Digest (4h-24h)   │                                    │
│       └───────────────────────────────────────────┘                                    │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Part 1 — Exactly 12 Primary Monitoring Panels

The unified **SAP Financial Analytics Executive & Operational Dashboard** comprises exactly **12 primary panels**.

| Panel ID | Panel Name | Purpose | Data Source | Metrics & Query / Aggregation | Refresh | Warning Threshold | Critical Threshold | Visualization | Drill-Down |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **PANEL-01** | **Pipeline Health** | Instant visual state of overall integration gateway health, DB connectivity, and upstream/downstream adapters. | Prometheus | `gateway_health_status{component=~"database\|sapAdapter\|analyticsAdapter"}` | 10s | Any component `DEGRADED` | Any component `DOWN` | Stat / Status Indicator with color mapping (Green/Yellow/Red) | `/api/v1/health` detailed JSON report |
| **PANEL-02** | **Processing Throughput** | Real-time rate of financial records processed per second across all active integration jobs. | Prometheus | `sum(rate(gateway_records_processed_total[1m])) by (job_code, domain)` | 15s | Throughput $< 50\text{ rec/s}$ during scheduled run | Throughput $= 0\text{ rec/s}$ during active batch | Time Series Graph (Records/sec) | Batch Ingestion Breakdown Dashboard |
| **PANEL-03** | **Processing Latency** | End-to-end duration from SAP extraction through normalization, validation, and analytics ingestion. | Prometheus | `histogram_quantile(0.95, sum(rate(gateway_pipeline_duration_seconds_bucket[5m])) by (le))` | 15s | $p95 > 60\text{ seconds}$ | $p95 > 120\text{ seconds}$ | Gauge & Heatmap with percentiles ($p50, p90, p95, p99$) | Distributed Trace Explorer (Elastic APM / Jaeger) |
| **PANEL-04** | **Success / Failure Rate** | Percentage ratio of successfully completed job executions vs failed executions. | Prometheus | `sum(rate(gateway_jobs_completed_total{status="SUCCESS"}[5m])) / sum(rate(gateway_jobs_completed_total[5m])) * 100` | 30s | Success Rate $< 99.0\%$ | Success Rate $< 95.0\%$ | Stacked Bar Chart & Circular Donut | Failed Job Executions List |
| **PANEL-05** | **Error Distribution** | Real-time classification of active errors broken down by taxonomy class (`TRANSIENT`, `PERMANENT`, `DATA_QUALITY`, `SYSTEM`). | Elasticsearch / PostgreSQL | `sum(gateway_error_events_total) by (error_class, sub_category)` | 30s | Any `P2` error $> 5\text{/min}$ | Any `P1` error $\ge 1$ | Horizontal Bar Chart & Pie Chart | Error Log Search with `correlation_id` filter |
| **PANEL-06** | **Retry Activity** | Frequency and intensity of jittered exponential backoff retries on external SAP/Analytics endpoints. | Prometheus | `sum(rate(gateway_retry_attempts_total[5m])) by (service, attempt)` | 15s | Retry Rate $> 5\text{ retries/min}$ | Retry Rate $> 20\text{ retries/min}$ | Stacked Time Series Area Chart | Transient Network & SAP Gateway Latency Panel |
| **PANEL-07** | **Circuit Breaker State** | Current operational state of circuit breakers guarding SAP S/4HANA OData, Analytics Platform, and Kafka. | Prometheus | `gateway_circuit_breaker_state{state=~"CLOSED\|OPEN\|HALF_OPEN"}` | 5s | State $= \text{HALF\_OPEN}$ | State $= \text{OPEN}$ | Multi-State Timeline & Hexagonal Status Badge | Circuit Breaker Metrics & Trip History |
| **PANEL-08** | **DLQ Volume & Aging** | Total count of quarantined messages in Dead Letter Queue and age distribution of open exceptions. | PostgreSQL | `SELECT status, count(*), min(created_at) FROM dead_letter_queue WHERE is_resolved=false GROUP BY status` | 30s | Total Open $> 20$ or Age $> 4\text{h}$ | Total Open $> 100$ or Age $> 24\text{h}$ | Bar Gauge with Aging Buckets ($<4\text{h}, 4-24\text{h}, >24\text{h}$) | Interactive DLQ Management & Replay Console |
| **PANEL-09** | **Reconciliation Status** | Summary of 4-dimension reconciliation results (Completeness, Accuracy, Timeliness, Consistency). | PostgreSQL | `SELECT status, count(*) FROM batch_reconciliations WHERE created_at >= NOW() - INTERVAL '24 HOURS' GROUP BY status` | 60s | Unreconciled Batches $> 0$ | Unreconciled Batches $> 3$ | Dimension Scorecard Table with Pass/Fail Badges | Detailed Batch Reconciliation Break Report |
| **PANEL-10** | **Data-Quality Failures** | Frequency and distribution of Data Quality rule breaches across the 28 DQ rules. | Elasticsearch / PostgreSQL | `top_k(10, sum(rate(gateway_dq_rule_violations_total[1h])) by (rule_id, domain))` | 60s | Any Rule $> 10\text{ breaches/hr}$ | Any Rule $> 50\text{ breaches/hr}$ | Horizontal Pareto Bar Chart | DQ Rule Inspection & Master Data Delta Trigger |
| **PANEL-11** | **Infrastructure Health** | Hardware resource utilization on processing nodes (CPU, Memory Heap, Disk Space, DB Pool). | Prometheus | `100 - (node_filesystem_free_bytes / node_filesystem_size_bytes * 100)`<br>`process_resident_memory_bytes` | 15s | Disk $> 85\%$ or Memory $> 80\%$ | Disk $> 90\%$ or Memory $> 90\%$ | Multi-Gauge & System Resource Trend Lines | Node Exporter Host Metrics Dashboard |
| **PANEL-12** | **SLA / SLO Compliance** | Rolling 30-day compliance against contractual Availability ($99.9\%$), Latency ($<120\text{s}$), and Accuracy ($100\%$). | Prometheus | `(sum(gateway_sla_compliant_batches_total[30d]) / sum(gateway_sla_total_batches[30d])) * 100` | 5m | SLO $< 99.5\%$ | SLO $< 99.0\%$ | Single Stat with Historical Sparkline & Target Marker | Monthly SOX Audit & Executive Report Generator |

---

## 3. Part 2 — Structured JSON Logging Standard (14 Mandatory Fields)

Every log entry generated across the integration gateway must be emitted as a single-line, valid structured JSON object complying with the following 14 mandatory fields.

### Mandatory Logging Schema Specification

| # | Field Name | Datatype | Required / Optional | Description | Example |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **`correlation_id`** | `String (UUIDv4)` | **Mandatory** | Unique end-to-end request/transaction correlation identifier propagated across all microservices, logs, audit events, and headers. | `"87b2b80a-9d93-4a6c-9476-dcf02fa5bc4e"` |
| 2 | **`timestamp`** | `String (ISO-8601)` | **Mandatory** | Precise UTC timestamp formatted with millisecond precision (`YYYY-MM-DDTHH:mm:ss.sssZ`). | `"2026-08-19T14:30:15.124Z"` |
| 3 | **`level`** | `Enum` | **Mandatory** | Standardized log level severity: `fatal`, `error`, `warn`, `info`, `debug`, `trace`. | `"info"` |
| 4 | **`service_name`** | `String` | **Mandatory** | Canonical identifier of the emitting microservice. | `"sap-financial-analytics-gateway"` |
| 5 | **`environment`** | `String` | **Mandatory** | Deployment runtime environment: `production`, `staging`, `development`, `test`. | `"production"` |
| 6 | **`component`** | `String` | **Mandatory** | Subsystem / architectural module emitting the log: `SAP_ADAPTER`, `ANALYTICS_ADAPTER`, `TRANSFORMATION_ENGINE`, `RECONCILIATION_ENGINE`, `DLQ_SERVICE`, `CIRCUIT_BREAKER`, `RETRY_POLICY`. | `"RECONCILIATION_ENGINE"` |
| 7 | **`action`** | `String` | **Mandatory** | Specific operation or lifecycle event executed: `EXTRACT_ODATA`, `TRANSFORM_RECORD`, `BATCH_INGEST`, `RECONCILE_EVAL`, `CIRCUIT_TRIP`, `DLQ_ENQUEUE`, `REPLAY_ATTEMPT`. | `"RECONCILE_EVAL"` |
| 8 | **`job_id`** | `String (UUID)` | **Mandatory** | Integration Job or Execution instance ID. Default to `"SYSTEM"` for background platform tasks. | `"exec_990142_b1"` |
| 9 | **`business_key`** | `String` | **Mandatory** | Domain business document identifier (e.g., SAP Document Number, Batch ID, Vendor ID). If not applicable, `"N/A"`. | `"DOC-1000000420"` |
| 10 | **`duration_ms`** | `Number (Float)` | **Mandatory** | Execution time of the logged operation in milliseconds. `0.0` for instantaneous events. | `42.5` |
| 11 | **`status`** | `Enum` | **Mandatory** | Result status of the logged action: `SUCCESS`, `FAILURE`, `WARNING`, `IN_PROGRESS`. | `"SUCCESS"` |
| 12 | **`error_details`** | `Object / Null` | **Mandatory** | Structured error payload if status is `FAILURE` or `WARNING`; `null` on success. Contains `error_id`, `error_class`, `error_code`, `message`, `stack`. | `{"error_id": "ERR-RECON-001", "error_class": "DATA_QUALITY", "message": "Count mismatch"}` |
| 13 | **`http_context`** | `Object / Null` | **Mandatory** | HTTP request context containing `method`, `url`, `status_code`, `client_ip`, and `user_agent`; `null` for internal worker tasks. | `{"method": "GET", "url": "/api/v1/health", "status_code": 200, "client_ip": "10.0.4.12"}` |
| 14 | **`actor`** | `String` | **Mandatory** | Identity of the triggering user or system service principal: `"SYSTEM"`, `"BATCH_SCHEDULER"`, or operator email. | `"data.steward@corp.internal"` |

---

### Example Production Log Entry

```json
{
  "correlation_id": "87b2b80a-9d93-4a6c-9476-dcf02fa5bc4e",
  "timestamp": "2026-08-19T14:30:15.124Z",
  "level": "warn",
  "service_name": "sap-financial-analytics-gateway",
  "environment": "production",
  "component": "RECONCILIATION_ENGINE",
  "action": "RECONCILE_EVAL",
  "job_id": "exec_990142_b1",
  "business_key": "DOC-1000000420",
  "duration_ms": 154.2,
  "status": "WARNING",
  "error_details": {
    "error_id": "ERR-RECON-001",
    "error_class": "DATA_QUALITY",
    "error_code": "RECORD_COUNT_MISMATCH",
    "message": "Record count mismatch: Extracted 350 from SAP but target contains 348",
    "stack": null
  },
  "http_context": null,
  "actor": "BATCH_SCHEDULER"
}
```

---

## 4. Part 3 — 16 Concrete Alert Rules (P1–P4 Severity Model)

Every alert rule is configured with an explicit trigger condition, Prometheus metric, severity, notification channel, SLA, automated remediation, and clear recovery condition.

| Alert ID | Alert Name | Trigger Condition | Metric & Threshold | Severity | Notification Channel | Recipient | SLA | Automated Action | Recovery Condition |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **ALERT-01** | **Kafka Broker Unreachable** | Gateway cannot reach Kafka cluster for event publishing. | `gateway_kafka_connected == 0` for $> 1\text{ min}$ | **P1** | PagerDuty High-Urgency + Voice Call | Infrastructure & SRE On-Call Team | **15 Mins** | 1. Trip circuit breaker to `OPEN`<br>2. Buffer outgoing events to PostgreSQL DLQ spool | `gateway_kafka_connected == 1` for 3 consecutive minutes |
| **ALERT-02** | **Disk Space Below 10%** | Gateway host volume free space $\le 10\%$. | `node_filesystem_free_bytes / node_filesystem_size_bytes < 0.10` | **P2** | PagerDuty + Slack `#infra-alerts` | Cloud Platform Engineering | **1 Hour** | 1. Execute automated log truncation script<br>2. Request EBS volume expansion | Disk free space $> 20\%$ |
| **ALERT-03** | **High Error Rate** | Pipeline failure rate exceeds $5\%$ over a 5-minute rolling window. | `rate(gateway_jobs_failed_total[5m]) / rate(gateway_jobs_total[5m]) > 0.05` | **P2** | PagerDuty + Slack `#gateway-ops` | Integration Operations Team | **1 Hour** | 1. Capture stack traces to diagnostic snapshot<br>2. Scale worker pods if memory bound | Failure rate $< 1\%$ for 10 minutes |
| **ALERT-04** | **Excessive Retries** | Retry attempt frequency exceeds $20\text{ retries/min}$. | `sum(rate(gateway_retry_attempts_total[5m])) > 20` | **P3** | Slack `#gateway-ops` | Integration Operations Team | **4 Hours** | Dynamic concurrency reduction on upstream SAP extraction threads | Retry rate $< 5\text{ retries/min}$ for 15 minutes |
| **ALERT-05** | **Circuit Breaker OPEN** | Circuit breaker tripped to `OPEN` state for SAP or Analytics. | `gateway_circuit_breaker_state{state="OPEN"} == 1` for $> 30\text{s}$ | **P2** | PagerDuty + Slack `#gateway-alerts` | Integration SRE & Data Engineering | **30 Mins** | 1. Fast-fail incoming requests with HTTP 503<br>2. Schedule half-open probe testing | Circuit breaker state returns to `CLOSED` |
| **ALERT-06** | **DLQ Growth** | Unresolved Dead Letter Queue message count exceeds 50 items. | `gateway_dlq_unresolved_count > 50` | **P2** | Slack `#finance-reconciliation` + Email | Data Stewards & Financial Operations | **2 Hours** | Freeze automated batch commit; request steward batch triage | DLQ count $< 10$ unresolved items |
| **ALERT-07** | **Reconciliation Failure** | A batch run fails overall reconciliation across the 4 dimensions. | `gateway_reconciliation_status{status="UNRECONCILED"} > 0` | **P2** | Slack `#finance-reconciliation` + PagerDuty | Financial Controllers & Data Stewards | **2 Hours** | 1. Generate break report<br>2. Quarantine batch payload to DLQ | Subsequent batch run passes reconciliation |
| **ALERT-08** | **Record Count Mismatch** | Delta between extracted SAP count and target ingested count $\neq 0$. | `gateway_reconciliation_count_difference != 0` | **P2** | Slack `#finance-reconciliation` | Financial Operations | **2 Hours** | Trigger automated delta record isolation and investigation workflow | Count difference $= 0$ on replay |
| **ALERT-09** | **Checksum Variance** | SHA-256 payload hash or financial sum balance delta $> \$0.00$. | `gateway_reconciliation_sum_difference_usd > 0` | **P2** | Email `data-stewards@corp` + Jira | Data Stewards & Financial Controllers | **4 Hours** | Quarantine batch in DLQ; suspend financial period commit | Sum difference $= \$0.00$ and hashes match |
| **ALERT-10** | **Referential Integrity Failure** | Unresolved master data foreign key count $> 0$. | `gateway_dq_referential_integrity_errors > 0` | **P2** | Slack `#master-data-ops` | Master Data Governance Team | **2 Hours** | 1. Trigger automated master data delta sync (`CSKS`/`SKA1`)<br>2. Stage transactions to DLQ | Unresolved foreign keys $= 0$ after sync |
| **ALERT-11** | **Pipeline SLA Breach** | End-to-end batch processing duration exceeds SLA limit ($> 120\text{s}$). | `gateway_pipeline_duration_seconds > 120` | **P3** | Slack `#gateway-ops` | Integration Operations Team | **4 Hours** | Profile slow query logs and record chunking performance | Pipeline duration $\le 60\text{s}$ for 3 consecutive batches |
| **ALERT-12** | **Processing Latency Breach** | $p95$ API response time exceeds $5,000\text{ ms}$. | `histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m])) > 5.0` | **P3** | Slack `#gateway-ops` | Platform Engineering | **4 Hours** | Enable HTTP keep-alive pooling & scale Node.js worker instances | $p95$ latency $< 2,000\text{ ms}$ for 10 minutes |
| **ALERT-13** | **Data-Quality Failure Spike** | DQ rule breach frequency $> 30\text{ breaches/min}$. | `sum(rate(gateway_dq_rule_violations_total[5m])) > 30` | **P3** | Daily Digest + Slack `#dq-alerts` | Business Analysts & Data Stewards | **24 Hours** | Generate DQ violation breakdown report by rule ID | DQ violations $< 5\text{ breaches/min}$ |
| **ALERT-14** | **Service Availability Degradation** | Health endpoint `/api/v1/health` reports status `DEGRADED` or `DOWN`. | `gateway_up == 0` for $> 1\text{ min}$ | **P1** | PagerDuty High-Urgency + Voice Call | Infrastructure & SRE On-Call Team | **15 Mins** | 1. Container auto-restart by orchestrator<br>2. DNS failover to standby node | `/api/v1/health` returns HTTP 200 with status `UP` |
| **ALERT-15** | **Resource Exhaustion** | CPU or Memory usage exceeds $90\%$ for $> 5\text{ minutes}$. | `process_cpu_usage_percent > 90` or `process_heap_used_percent > 90` | **P1** | PagerDuty High-Urgency | Cloud Platform Engineering | **15 Mins** | 1. Trigger heap profile dump<br>2. Auto-scale container horizontal replicas | CPU and Memory $< 70\%$ for 10 minutes |
| **ALERT-16** | **OAuth Token Expiration / Auth Failure** | OAuth 2.0 client credential authentication failure (HTTP 401). | `gateway_auth_failures_total > 0` | **P1** | PagerDuty + Security Slack `#secops` | SecOps & Integration Team | **30 Mins** | Invalidate cached tokens; trigger key vault rotation alert | Successful OAuth token grant confirmed |

---

## 5. Part 4 — Technology Stack & Integration Architecture

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                        OBSERVABILITY TECHNOLOGY STACK INTEGRATION                      │
│                                                                                        │
│   ┌────────────────────────────────────────────────────────────────────────────────┐   │
│   │                              PROMETHEUS                                        │   │
│   │ - Pulls metrics from Fastify `/metrics` endpoint every 15s                     │   │
│   │ - Evaluates Alerting Rules every 15s (16 Alert Rules)                          │   │
│   │ - Forwards firing alerts to Alertmanager -> PagerDuty                          │   │
│   └──────────────────────────────────────┬─────────────────────────────────────────┘   │
│                                          │                                             │
│                                          ▼                                             │
│   ┌────────────────────────────────────────────────────────────────────────────────┐   │
│   │                                GRAFANA                                         │   │
│   │ - Visualizes 12 primary panels using PromQL & PostgreSQL data sources          │   │
│   │ - Displays warning & critical threshold boundaries                             │   │
│   │ - Provides drill-down links to Kibana logs via correlation_id URL query        │   │
│   └────────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                        │
│   ┌────────────────────────────────────────────────────────────────────────────────┐   │
│   │                           ELK STACK (Elasticsearch / Kibana)                   │   │
│   │ - Ingests 14-field JSON logs from Pino via Filebeat daemon                     │   │
│   │ - Indexes `correlation_id`, `component`, `action`, `error_details.error_id`    │   │
│   │ - Enforces 90-Day Index Lifecycle Management (ILM) Retention Policy            │   │
│   │ - Kibana Discover allows instantaneous distributed trace correlation           │   │
│   └────────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                        │
│   ┌────────────────────────────────────────────────────────────────────────────────┐   │
│   │                               PAGERDUTY                                        │   │
│   │ - Routes P1 alerts (Kafka crash, Service down) to SRE On-Call with 15m SLA     │   │
│   │ - Routes P2 alerts (Reconciliation break, DLQ surge) to Data Stewards (2h SLA) │   │
│   │ - Multi-tier escalation policies with automated voice call & SMS paging        │   │
│   └────────────────────────────────────────────────────────────────────────────────┘   │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### 1. Prometheus Configuration & Responsibilities
- **Metrics Collection:** Scrapes application metrics every $15\text{ seconds}$ via `@fastify` Prometheus exporter or custom metric registry.
- **Key Metrics Exported:** `gateway_records_processed_total`, `gateway_pipeline_duration_seconds`, `gateway_retry_attempts_total`, `gateway_circuit_breaker_state`, `gateway_reconciliation_status`, `gateway_dlq_unresolved_count`.
- **Alert Evaluation:** Prometheus Alertmanager evaluates the 16 alerting rules every $15\text{ seconds}$ and groups firing alerts to avoid alert storms.

### 2. Grafana Dashboard Configuration & Responsibilities
- **Dashboards:** Hosts the unified 12-panel dashboard with auto-refresh intervals ($5\text{s}$ to $60\text{s}$).
- **Threshold Visualization:** Implements color-coded thresholds (Green: Normal, Amber: Warning, Red: Critical).
- **Drill-Down Links:** Clicking a data point in Grafana deep-links directly into Kibana Discover filtered by `correlation_id="${__data.fields.correlation_id}"`.

### 3. ELK Stack (Elasticsearch, Logstash/Filebeat, Kibana) Responsibilities
- **Log Ingestion:** Filebeat collects container JSON logs from `/var/log/containers/*.log` and streams to Elasticsearch with dynamic mapping.
- **Search & Indexing:** Dedicated indices `gateway-logs-YYYY.MM.DD` with fast keyword search on `correlation_id`, `job_id`, and `business_key`.
- **Retention:** Index Lifecycle Management (ILM) retains hot logs for 14 days, warm logs for 90 days, and automatically archives after 90 days.

### 4. PagerDuty Integration & Responsibilities
- **On-Call Escalation:** P1 incidents trigger simultaneous SMS, mobile push notification, and phone call escalation. If unacknowledged within 5 minutes, escalates to Secondary SRE Lead.
- **Routing Rules:**
  - `service == "INFRASTRUCTURE"` $\implies$ SRE Infrastructure On-Call.
  - `service == "DATA_QUALITY"` $\implies$ Financial Data Stewards.
  - `service == "SECURITY"` $\implies$ SecOps Incident Response Team.
