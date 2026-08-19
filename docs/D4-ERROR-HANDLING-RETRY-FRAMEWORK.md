# Deliverable 4: Error Handling & Retry Framework (D4)

**Project:** SAP Financial Analytics Integration Gateway  
**Document ID:** D4-SPEC-ERROR-RETRY-V1.0  
**Version:** 1.0.0  
**Status:** IMPLEMENTATION-READY  

---

## 1. Executive Summary & Architecture Context

The **SAP Financial Analytics Integration Gateway** provides an enterprise-grade error taxonomy, resilience framework, and Dead Letter Queue (DLQ) subsystem to ensure **zero silent data loss** and maintain strict financial auditability.

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                          ERROR & RESILIENCE SUBSYSTEM ARCHITECTURE                     │
│                                                                                        │
│     Incoming Integration Payload (SAP S/4HANA OData / Event)                           │
│                              │                                                         │
│                              ▼                                                         │
│                 ┌─────────────────────────┐                                            │
│                 │   Pipeline Execution    │                                            │
│                 └────────────┬────────────┘                                            │
│                              │                                                         │
│                    [Operation Encounters Error]                                        │
│                              │                                                         │
│                              ▼                                                         │
│                 ┌─────────────────────────┐                                            │
│                 │ Error Taxonomy Registry │                                            │
│                 │   (4 Top-Level Classes) │                                            │
│                 └────────────┬────────────┘                                            │
│                              │                                                         │
│         ┌────────────────────┴────────────────────┐                                    │
│         ▼                                         ▼                                    │
│  [TRANSIENT FAULT]                         [PERMANENT / DATA QUALITY]                  │
│  (Timeout, 429, 503)                       (401, Schema Break, Checksum)               │
│         │                                         │                                    │
│         ▼                                         │ (Do NOT Retry)                     │
│  ┌─────────────────────────┐                      │                                    │
│  │ Circuit Breaker Guard   │                      │                                    │
│  │ (CLOSED/OPEN/HALF_OPEN) │                      │                                    │
│  └────────────┬────────────┘                      │                                    │
│               │                                   │                                    │
│         [Is CLOSED?]                              │                                    │
│         ├── NO ──► Fast-Fail (HTTP 503)           │                                    │
│         │                                         │                                    │
│         └── YES ──► Jittered Exponential Backoff  │                                    │
│                     wait = min(cap, rand(b, 2^a)) │                                    │
│                           │                       │                                    │
│                     [Exhausted?]                  │                                    │
│                     ├── NO ──► Retry              │                                    │
│                     └── YES                       │                                    │
│                          │                        │                                    │
│                          ▼                        ▼                                    │
│                 ┌───────────────────────────────────┐                                  │
│                 │   Dead Letter Queue (DLQ Core)    │                                  │
│                 │ - 90-Day Extended Retention       │                                  │
│                 │ - Original Payload Preservation   │                                  │
│                 │ - Complete Error Diagnostics      │                                  │
│                 │ - Controlled Replay & Audit Trail │                                  │
│                 └───────────────────────────────────┘                                  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Complete Error Classification Taxonomy

The integration gateway classifies all errors into **four top-level classes**, organized into operational sub-categories.

### Top-Level Classes:
1. **`TRANSIENT`**: Temporary operational or network impediments. Self-healing through automated retries with exponential backoff.
2. **`PERMANENT`**: Unrecoverable without administrative or configuration intervention (e.g. invalid credentials, missing authorization, deprecated endpoint). Never retried automatically.
3. **`DATA_QUALITY`**: Payload, business rule, schema, or financial reconciliation anomalies. Bypasses retries, routes to Dead Letter Queue (DLQ), and triggers data steward workflows.
4. **`SYSTEM`**: Platform, node, broker, or infrastructure resource failures requiring immediate platform engineering / SRE intervention.

---

### Detailed Taxonomy Table & Specific Error Conditions

| Error ID | Error Class | Sub-Category | Description & Detection Condition | Retryable | Severity | Automated Action | Notification Channel | SLA | Recovery Strategy |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **ERR-RECON-001** | `DATA_QUALITY` | Reconciliation | **Record count mismatch between source and target:** Extracted SAP count $\neq$ ingested Analytics count. | **No** | **P2** | 1. Generate reconciliation break report<br>2. Trigger automated investigation workflow | Slack `#finance-reconciliation` & PagerDuty | 2 Hours | Isolate delta records, generate reconciliation diff, initiate targeted batch re-extraction for mismatched document range. |
| **ERR-RECON-002** | `DATA_QUALITY` | Reconciliation | **Checksum variance exceeds tolerance threshold:** SHA-256 batch hash or net balance hash mismatch $> 0.00\%$. | **No** | **P2** | 1. Generate break report<br>2. Escalate to Data Steward & freeze batch commit | Email `data-stewards@corp` & Jira Ticket | 4 Hours | Quarantine batch in DLQ, inspect individual line item currency/rounding transformations, verify SAP change logs. |
| **ERR-RECON-003** | `DATA_QUALITY` | Reconciliation | **Referential integrity violation in target:** Target analytics schema rejects foreign key (e.g. Cost Center / GL Account missing). | **No** | **P2** | 1. Identify missing master data entity<br>2. Trigger master-data resync workflow | Slack `#master-data-ops` & Kafka Event | 2 Hours | Trigger delta sync of master data (`CSKS`/`SKA1`), re-queue dependent transactional batch once master record is validated. |
| **ERR-SYS-001** | `SYSTEM` | Infrastructure | **Kafka broker unreachable:** Network partition, broker crash, or cluster quorum loss during event publishing. | **Yes** | **P1** | 1. Trigger circuit breaker to OPEN<br>2. Alert Infrastructure / SRE Team immediately | PagerDuty High-Urgency & Ops Call | 15 Mins | Gateway falls back to local spool/PostgreSQL DLQ buffer; broker failover / DNS reconnection; replay from spool on recovery. |
| **ERR-SYS-002** | `SYSTEM` | Infrastructure | **Disk space below 10% on processing node:** Local gateway storage partition usage $\ge 90\%$. | **No** | **P2** | 1. Alert infrastructure team<br>2. Automatically archive & truncate rotated logs<br>3. Request volume expansion | PagerDuty & Slack `#infra-alerts` | 1 Hour | Execute automated cleanup of scratch/tmp files, compress historical rotated logs, trigger dynamic cloud volume expansion. |
| **ERR-TRANS-001** | `TRANSIENT` | Network & HTTP | **Upstream HTTP 503 / 504 Gateway Timeout:** SAP S/4HANA or Analytics server temporarily overloaded or restarting. | **Yes** | **P3** | Apply exponential backoff with full jitter (max 4 attempts). | Structured Log Warning | 4 Hours | Allow retry algorithm to handle transient recovery. If exhausted, trip circuit breaker and quarantine batch to DLQ. |
| **ERR-TRANS-002** | `TRANSIENT` | Upstream Throttling | **SAP OData Rate Limit Exceeded (HTTP 429):** API rate limit ceiling reached on ERP gateway. | **Yes** | **P3** | Pause worker thread according to `Retry-After` header or jittered backoff. | Structured Log Warning | 1 Hour | Dynamic concurrency reduction; backoff transmission rate until quota window refreshes. |
| **ERR-TRANS-003** | `TRANSIENT` | Database | **Database Deadlock / Lock Acquisition Timeout:** Concurrent batch jobs attempting row-level update on same execution. | **Yes** | **P3** | Immediate retry with short random jitter ($50\text{ms}-200\text{ms}$). | Structured Log Warning | Immediate | Retry transaction with fresh snapshot isolation. |
| **ERR-PERM-001** | `PERMANENT` | Authentication | **Invalid OAuth Client Credentials (HTTP 401):** Expired client secret, invalid client ID, or revoked certificate. | **No** | **P1** | Invalidate local token cache; notify SecOps and Integration Operations. | PagerDuty & Security Slack | 30 Mins | Rotate and deploy updated OAuth credentials via enterprise key vault; re-authenticate. |
| **ERR-PERM-002** | `PERMANENT` | Authorization | **Missing SAP Authorization Object (HTTP 403):** Service account lacks `S_TABU_DIS` or company code activity permission. | **No** | **P2** | Abort extraction job; generate access request payload with required SAP auth object. | ServiceNow Security Ticket | 2 Hours | SAP Basis team grants required authorization role (`Z_FI_GATEWAY_READ`) to integration service principal. |
| **ERR-PERM-003** | `PERMANENT` | Endpoint Invariant | **Endpoint Not Found (HTTP 404):** Requested OData entity set or analytics schema version deprecated or mistyped. | **No** | **P2** | Terminate job immediately; log configuration path anomaly. | Jira Bug Ticket | 4 Hours | Update endpoint URL configuration in environment vault to matching API version. |
| **ERR-DQ-001** | `DATA_QUALITY` | Schema Validation | **Mandatory Business Key Missing:** Record lacks Company Code, Document Number, or Fiscal Year. | **No** | **P3** | Route offending record to Dead Letter Queue; continue processing valid batch items. | Daily DQ Summary Email | 24 Hours | Source system data hygiene remediation or transformation mapping update. |
| **ERR-DQ-002** | `DATA_QUALITY` | Domain Constraint | **Invalid ISO 4217 Currency Code:** Extracted currency code string fails 3-letter alphabetic ISO validation. | **No** | **P3** | Route record to DLQ; log validation issue with field path. | Daily DQ Summary Email | 24 Hours | Correct master currency mapping table or reject malformed source record. |

---

## 3. Circuit Breaker State Machine & Integration

### 3.1 State Machine Specification

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                        CIRCUIT BREAKER STATE MACHINE TRANSITIONS                       │
│                                                                                        │
│              ┌────────────────────────────────────────────────────────┐                │
│              │                                                        │                │
│              ▼                                                        │                │
│       ┌──────────────┐         Consecutive Failures >= 5       ┌──────────────┐        │
│       │    CLOSED    │ ──────────────────────────────────────► │     OPEN     │        │
│       │ (Normal Ops) │                                         │ (Fast-Fail)  │        │
│       └──────────────┘                                         └──────────────┘        │
│              ▲                                                        │                │
│              │                                                        │ Reset Timeout  │
│              │ Consecutive Probes Succeeded (>= 2)                    │ (30 Seconds)   │
│              │                                                        ▼                │
│       ┌──────────────┐         Single Probe Failed             ┌──────────────┐        │
│       │  HALF_OPEN   │ ──────────────────────────────────────► │  HALF_OPEN   │        │
│       │ (Trial Probe)│                                         │ (State Entry)│        │
│       └──────────────┘                                         └──────────────┘        │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### 3.2 Configurable Parameters

| Parameter | Type | Default Value | Description |
| :--- | :--- | :--- | :--- |
| `failureThreshold` | Integer | `5` | Number of consecutive failed executions required in `CLOSED` state to trip the circuit to `OPEN`. |
| `openDurationMs` | Integer (ms) | `30000` (30s) | Duration the circuit remains in `OPEN` state before transitioning to `HALF_OPEN`. |
| `halfOpenProbeCount` | Integer | `3` | Maximum concurrent or total trial probe requests allowed through in `HALF_OPEN` state. |
| `successThresholdToClose` | Integer | `2` | Number of consecutive successful probe executions required in `HALF_OPEN` to reset state to `CLOSED`. |

### 3.3 State Transition & Operational Rules:
1. **Failure Handling in `CLOSED`:**
   - Every request is permitted through.
   - Successful execution resets `consecutiveFailures` counter to `0`.
   - Consecutive failures increment counter. When `consecutiveFailures >= failureThreshold` ($5$), circuit trips to `OPEN`.
2. **Request Rejection in `OPEN`:**
   - Requests are immediately rejected (**fail-fast**) without invoking external systems.
   - Rejections throw `CircuitBreakerOpenError` (HTTP 503) with the remaining cooldown seconds in the error message.
   - Increments `totalRejections` metric.
3. **Probe Behavior in `HALF_OPEN`:**
   - When `openDurationMs` (30s) elapses, the first incoming request transitions the circuit to `HALF_OPEN`.
   - Allows up to `halfOpenProbeCount` ($3$) controlled probe requests.
   - If active probes equal `halfOpenProbeCount`, excess requests fail-fast.
4. **Transition from `HALF_OPEN` back to `OPEN`:**
   - If **any** trial probe request fails $\implies$ circuit immediately re-trips to `OPEN` for another full `openDurationMs` cooldown window.
5. **Transition from `HALF_OPEN` to `CLOSED`:**
   - If `successThresholdToClose` ($2$) consecutive trial probes succeed $\implies$ circuit transitions to `CLOSED`, resetting all failure counters.

### 3.4 Circuit Breaker + Retry Interaction
- **Layering:** Retries operate at the **per-request / batch level**; the Circuit Breaker operates at the **service level**.
- **Counter Increment:** An operation counts as **1 failure** toward the circuit threshold only after all its retry attempts are exhausted.
- **Fast-Bypass:** If the Circuit Breaker is `OPEN`, the retry policy does not execute attempts or wait on backoff; it fast-fails immediately.

---

## 4. Dead Letter Queue (DLQ) Architecture

The **Dead Letter Queue** isolates unprocessable payloads, failed batches, and reconciliation breaks, preventing system blockage while providing full visibility and recovery capabilities.

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                               DEAD LETTER QUEUE (DLQ) LIFECYCLE                        │
│                                                                                        │
│      [Pipeline Failure / Poison Pill / Reconciliation Break]                           │
│                                │                                                       │
│                                ▼                                                       │
│                           ┌─────────┐                                                  │
│                           │ FAILED  │                                                  │
│                           └────┬────┘                                                  │
│                                │                                                       │
│                                ▼                                                       │
│                           ┌─────────┐                                                  │
│                           │   DLQ   │ ◄── Extended Retention (90 Days)                 │
│                           └────┬────┘                                                  │
│                                │                                                       │
│                  Operator Inspects / Diagnoses Root Cause                              │
│                                │                                                       │
│                                ▼                                                       │
│                           ┌───────────┐                                                │
│                           │ INSPECTED │                                                │
│                           └─────┬─────┘                                                │
│                                 │                                                      │
│                  Controlled Replay / Re-execution Triggered                            │
│                                 │                                                      │
│                                 ▼                                                      │
│                         ┌──────────────┐                                               │
│                         │ REPROCESSING │                                               │
│                         └───────┬──────┘                                               │
│                                 │                                                      │
│                ┌────────────────┴────────────────┐                                     │
│                ▼                                 ▼                                     │
│          ┌───────────┐                 ┌──────────────────┐                            │
│          │  SUCCESS  │                 │ REPROCESS_FAILED │                            │
│          │ (Resolved)│                 │ (Retry Allowed   │                            │
│          └───────────┘                 │  up to 3 Max)    │                            │
│                                        └──────────────────┘                            │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### 4.1 DLQ Data Model Attributes

| Attribute | Datatype | Description |
| :--- | :--- | :--- |
| `id` | `UUID` | Unique primary key for the DLQ entry. |
| `correlationId` | `String` | End-to-end tracing correlation identifier (`x-correlation-id`). |
| `sourceSystem` | `String` | Upstream originating system (`SAP_S4HANA`). |
| `targetSystem` | `String` | Downstream destination platform (`FINANCIAL_ANALYTICS`). |
| `businessKey` | `String` | Functional identifier (e.g., SAP Document Number `1000000420`). |
| `errorId` | `String` | Taxonomy error identifier (e.g., `ERR-RECON-001`, `ERR-DQ-001`). |
| `errorClass` | `String` | Top-level error class (`TRANSIENT`, `PERMANENT`, `DATA_QUALITY`, `SYSTEM`). |
| `status` | `Enum` | Processing status: `FAILED`, `DLQ`, `INSPECTED`, `REPROCESSING`, `SUCCESS`, `REPROCESS_FAILED`. |
| `originalPayload`| `JSON` | Complete, pristine original source payload preserved without truncation. |
| `errorMessage` | `Text` | Diagnostic error message describing the failure. |
| `errorStack` | `Text` | Full execution stack trace for engineering triage. |
| `lastFailureReason`| `Text` | Updated diagnosis message from the most recent replay attempt. |
| `retryCount` | `Integer` | Number of initial pipeline retry attempts made before quarantine. |
| `reprocessAttempts`| `Integer`| Number of manual or automated DLQ replay attempts executed. |
| `isResolved` | `Boolean` | Flag indicating whether the issue has been resolved (`true` / `false`). |
| `inspectedBy` | `String` | User ID or email of the human operator/steward who triaged the record. |
| `inspectedAt` | `DateTime`| Timestamp when the record was inspected. |
| `reprocessedBy` | `String` | User ID or service principal that triggered the replay. |
| `lastReprocessedAt`| `DateTime`| Timestamp of the last replay attempt. |
| `resolvedAt` | `DateTime`| Timestamp when record was successfully resolved. |
| `resolutionNotes`| `Text` | Human operator explanation and root-cause resolution notes. |
| `retentionExpiresAt`| `DateTime`| Extended retention expiration date (Default: 90 days from creation). |
| `createdAt` | `DateTime`| Timestamp when the record entered the DLQ. |

### 4.2 DLQ Capabilities & Safeguards

1. **Manual Inspection & Search:**
   - Filter by `status`, `errorClass`, `errorId`, `sourceSystem`, `targetSystem`, `correlationId`, `businessKey`, and date range.
   - Operator inspection updates record to `INSPECTED`, records user attribution, and logs an audit trail entry.
2. **Reprocessing & Replay:**
   - Replay handler re-executes transformation, validation, and ingestion for the quarantined payload.
   - Controlled concurrency lock: Status is transitioned to `REPROCESSING` to prevent duplicate parallel replays.
3. **Protection Against Uncontrolled Replay:**
   - Maximum replay attempts enforced (`maxReprocessAttempts = 3`).
   - If max attempts are reached, automated replay is locked; requires manual master data resolution or code deployment.
4. **Guaranteed Failure Visibility (No Silent Drops):**
   - If reprocessing fails, status moves to `REPROCESS_FAILED` with updated `lastFailureReason` and audit event `DEAD_LETTER_ROUTED`. The record is never dropped or silently ignored.
5. **Full Auditability:**
   - Every status transition (`DLQ` $\rightarrow$ `INSPECTED` $\rightarrow$ `REPROCESSING` $\rightarrow$ `SUCCESS` / `REPROCESS_FAILED`) persists an immutable audit log entry via `AuditService`.

---

## 5. Comprehensive Error Notification Matrix

| Error Class | Severity | Notification Channel | Recipient | SLA | Automated Action |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **SYSTEM** | **P1** | PagerDuty High-Urgency + Voice Call | Infrastructure & SRE On-Call Team | **15 Mins** | 1. Trip circuit breaker to `OPEN`<br>2. Engage local spooling / buffer<br>3. Trigger automated infrastructure failover |
| **SYSTEM** | **P2** | PagerDuty + Slack `#infra-alerts` | Cloud Platform Engineering | **1 Hour** | 1. Execute automated disk log cleanup<br>2. Trigger cloud storage volume expansion request |
| **PERMANENT** | **P1** | PagerDuty + Security Slack `#secops` | SecOps & IAM Engineering Team | **30 Mins** | 1. Invalidate cached OAuth tokens<br>2. Trigger credential rotation alert in Key Vault |
| **PERMANENT** | **P2** | ServiceNow Security Incident + Email | SAP Basis & Security Team | **2 Hours** | 1. Abort extraction job<br>2. Generate SAP authorization role request (`S_TABU_DIS`) |
| **DATA_QUALITY** | **P2** | Slack `#finance-reconciliation` + PagerDuty | Financial Controller & Data Stewards | **2 Hours** | 1. Generate reconciliation break report<br>2. Quarantine batch to DLQ<br>3. Trigger master data delta sync |
| **DATA_QUALITY** | **P3** | Daily Digest Email + Jira Ticket | Business Analysts & Data Stewards | **24 Hours** | 1. Route invalid record to DLQ<br>2. Continue valid batch records<br>3. Log schema validation diagnostics |
| **TRANSIENT** | **P3** | Structured JSON Logs + Datadog APM | Integration Operations Team | **4 Hours** | 1. Apply jittered exponential backoff retries<br>2. Increment circuit breaker failure counters |
| **TRANSIENT** | **P4** | Structured JSON Logs | System Monitor | **24 Hours** | 1. Log query performance metrics<br>2. Record non-blocking latency warnings |
