# Project 1B: SAP Financial Analytics Integration Gateway

[![Node.js](https://img.shields.io/badge/Node.js-v22-green.svg)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-v5.7-blue.svg)](https://www.typescriptlang.org/)
[![Fastify](https://img.shields.io/badge/Fastify-v5-black.svg)](https://fastify.dev/)
[![Prisma](https://img.shields.io/badge/Prisma-v6-blueviolet.svg)](https://www.prisma.io/)
[![OpenAPI](https://img.shields.io/badge/OpenAPI-3.1-brightgreen.svg)](https://swagger.io/)

A production-grade enterprise API integration framework connecting **SAP S/4HANA ERP** with a **Financial Analytics Platform**.

---

## 🏛 Architecture Overview

The gateway applies **Clean Architecture (Hexagonal / Ports and Adapters)** to isolate SAP and Financial Analytics systems behind strongly typed interfaces, preventing vendor lock-in and allowing seamless switching between local mocks, staging sandboxes, and enterprise production environments.

```
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│                               ENTERPRISE INTEGRATION PIPELINE                            │
│                                                                                          │
│   ┌────────────────┐      ┌─────────────────────────┐      ┌─────────────────────────┐   │
│   │  SAP S/4HANA   │ ───► │  OAuth 2.0 Client Auth  │ ───► │ Data Extraction Engine  │   │
│   │  (OData v4)    │      │  (Token Grant / Cache)  │      │ (Pagination & Delta)    │   │
│   └────────────────┘      └─────────────────────────┘      └───────────┬─────────────┘   │
│                                                                        │                 │
│   ┌────────────────────────────────────────────────────────────────────┘                 │
│   ▼                                                                                      │
│   ┌─────────────────────────┐      ┌─────────────────────────┐                           │
│   │ Transformation Pipeline │ ───► │   Schema Validation     │                           │
│   │ (Normalizer / Currency) │      │      (Zod Engine)       │                           │
│   └─────────────────────────┘      └───────────┬─────────────┘                           │
│                                                │                                         │
│   ┌────────────────────────────────────────────┘                                         │
│   ▼                                                                                      │
│   ┌─────────────────────────┐      ┌─────────────────────────┐                           │
│   │ Deduplication Engine    │ ───► │ Batch Processing Engine │                           │
│   │ (Idempotency SHA-256)   │      │ (Chunking & Concurrency)│                           │
│   └─────────────────────────┘      └───────────┬─────────────┘                           │
│                                                │                                         │
│   ┌────────────────────────────────────────────┘                                         │
│   ▼                                                                                      │
│   ┌─────────────────────────┐      ┌─────────────────────────┐                           │
│   │   Financial Analytics   │ ───► │ Audit / DLQ / Monitors  │                           │
│   │   Ingest Platform       │      │ (Pino Structured Logs)  │                           │
│   └─────────────────────────┘      └─────────────────────────┘                           │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 📚 Deliverable Specifications

- **[Deliverable 3: Data Transformation Specification (D3)](file:///Users/harsh/Desktop/2/docs/D3-DATA-TRANSFORMATION-SPECIFICATION.md)** — 58 field mappings across 7 financial domains, Currency Conversion (Triangulation, ISO 4217, Banker's rounding), DFS Hierarchy Flattening, and SAP Fiscal-to-Calendar translation.
- **[Deliverable 4: Error Handling & Retry Framework (D4)](file:///Users/harsh/Desktop/2/docs/D4-ERROR-HANDLING-RETRY-FRAMEWORK.md)** — 4-class taxonomy (`TRANSIENT`, `PERMANENT`, `DATA_QUALITY`, `SYSTEM`), Full Jitter Exponential Backoff ($wait = \min(cap, \text{random}(base, 2^{attempt}))$, Circuit Breaker state machine (`CLOSED` $\leftrightarrow$ `OPEN` $\leftrightarrow$ `HALF_OPEN`), Dead Letter Queue (DLQ) with 90-day retention & controlled replay, and Error Notification Matrix.
- **[Deliverable 5: Reconciliation Logic & Data Quality Checks (D5)](file:///Users/harsh/Desktop/2/docs/D5-RECONCILIATION-DATA-QUALITY-SPECIFICATION.md)** — 4 Core Dimensions (`COMPLETENESS`, `ACCURACY`, `TIMELINESS`, `CONSISTENCY`), automated break reporting, Batch/Daily/Monthly SOX reports, and 28 concrete Data Quality rules.
- **[Deliverable 6: Monitoring & Alerting Dashboard Specification (D6)](file:///Users/harsh/Desktop/2/docs/D6-MONITORING-ALERTING-SPECIFICATION.md)** — 12 primary Grafana dashboard panels, 14-field structured JSON logging standard with mandatory `correlation_id`, 16 concrete alert rules across P1–P4, and Prometheus/Grafana/ELK/PagerDuty integration architecture.

---

## 📂 Repository Structure

```
├── src/
│   ├── config/              # Zod-validated environment configuration
│   ├── database/            # Prisma ORM client & health ping
│   ├── middleware/          # Correlation ID injection & RFC 7807 Error Handler
│   ├── modules/
│   │   ├── sap/             # SAP S/4HANA Port (ISapClientPort) & Mock Adapter
│   │   ├── analytics/       # Analytics Port (IAnalyticsClientPort) & Mock Adapter
│   │   ├── transformation/  # Data transformation & normalization port
│   │   ├── integration/     # End-to-end integration pipeline orchestrator
│   │   ├── jobs/            # Scheduled and on-demand job scheduler
│   │   └── audit/           # Audit logging service & repository
│   ├── routes/              # Fastify route controllers (Health, Probes)
│   ├── shared/
│   │   ├── errors/          # RFC 7807 problem details domain error classes
│   │   └── logger/          # Pino structured JSON logger with redaction
│   ├── app.ts               # Fastify app factory with Swagger, CORS, Helmet
│   └── server.ts            # Entrypoint with graceful shutdown orchestration
├── prisma/
│   └── schema.prisma        # PostgreSQL integration schema
├── tests/
│   ├── unit/                # Config, validation & domain error unit tests
│   └── integration/         # Health, OpenAPI & route integration tests
├── Dockerfile               # Multi-stage production container build
├── docker-compose.yml       # Stack configuration (PostgreSQL + Gateway)
├── openapi.yaml             # OpenAPI 3.1.0 specification
├── .env.example             # Environment template with zero hardcoded secrets
└── tsconfig.json            # Strict TypeScript configuration
```

---

## 🚀 Quickstart & Local Development

### 1. Prerequisites
- **Node.js**: >= 20.x (Recommended: v22.x)
- **npm**: >= 10.x
- **Docker & Docker Compose** (Optional for local PostgreSQL)

### 2. Installation
```bash
# Clone the repository
git clone <repo-url>
cd <repo-dir>

# Install dependencies
npm install

# Setup environment variables
cp .env.example .env
```

### 3. Generate Prisma Client
```bash
npm run prisma:generate
```

### 4. Run Development Server
```bash
npm run dev
```
The server will start at `http://localhost:3000`.

---

## 🐳 Docker Deployment

To launch the complete stack with PostgreSQL:

```bash
docker-compose up -d --build
```

- **Gateway Service**: `http://localhost:3000`
- **PostgreSQL**: `localhost:5432`

---

## 📖 API Documentation & Endpoints

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/docs` | `GET` | Interactive Swagger UI API documentation |
| `/api/v1/health` | `GET` | Comprehensive health check (Database, SAP, Analytics, Metrics) |
| `/api/v1/health/liveness` | `GET` | Container liveness probe (`ALIVE`) |
| `/api/v1/health/readiness` | `GET` | Backend readiness probe (`READY` / `NOT_READY`) |

---

## 🧪 Testing

Run test suites with Vitest:

```bash
# Run all tests
npm test

# Run unit tests only
npm run test:unit

# Run integration tests only
npm run test:integration

# Type check without emit
npm run lint
```

---

## 🔒 Security & Best Practices

- **Zero Secrets Committed**: All endpoints and credentials use `.env` configuration.
- **Redaction**: Pino structured logger automatically redacts sensitive headers, auth tokens, passwords, and client secrets.
- **RFC 7807 Error Responses**: Standardized JSON problem details with correlation IDs.
- **Correlation ID Tracking**: `x-correlation-id` is propagated across logs, requests, and downstream services.
