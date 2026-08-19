# Deliverable 3: Data Transformation Specification (D3)

**Project:** SAP Financial Analytics Integration Gateway  
**Document ID:** D3-SPEC-TRANSFORMATION-V1.0  
**Version:** 1.0.0  
**Status:** IMPLEMENTATION-READY  

---

## 1. Executive Summary & Architecture Context

The **SAP Financial Analytics Integration Gateway** bridges **SAP S/4HANA ERP** with the downstream **Financial Analytics Platform**. This document specifies the comprehensive data transformation rules, field-level mappings across 7 core financial domains (General Ledger, Accounts Payable, Accounts Receivable, Cost Center Accounting, Sales Orders, Fixed Assets, and Bank Statements), and advanced algorithmic transformation patterns for currency conversion, hierarchy flattening, and fiscal-to-calendar alignment.

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                          DATA TRANSFORMATION ENGINE ARCHITECTURE                       │
│                                                                                        │
│  ┌───────────────────────┐                                   ┌───────────────────────┐ │
│  │ SAP S/4HANA Payload   │                                   │  Analytics Data Model │ │
│  │  - BSEG / ACDOCA      │                                   │  - FactFinancialEntry │ │
│  │  - VBAK / VBAP (SO)   │                                   │  - FactSalesOrder     │ │
│  │  - ANLA / ANLC (FA)   │                                   │  - FactFixedAsset     │ │
│  │  - FEBKO / FEBEP (BS) │                                   │  - FactBankStatement  │ │
│  └───────────┬───────────┘                                   └───────────▲───────────┘ │
│              │                                                           │             │
│              ▼                                                           │             │
│  ┌───────────────────────────────────────────────────────────────────────┴───────────┐ │
│  │                       TRANSFORMATION PIPELINE CORE                                │ │
│  │                                                                                   │ │
│  │  1. Field Normalization & Type Coercion (58 Field Mappings across 7 Domains)      │ │
│  │  2. Currency Conversion (Triangulation, ISO 4217, ECB/TCURR Multi-rate Provider)│ │
│  │  3. Hierarchy Flattening (DFS Traversal, Cycle Detection, Path Materialization)   │ │
│  │  4. Fiscal Calendar Translation (SAP FY Variants K4/V3/V6, Special Period 13-16)  │ │
│  │  5. Schema & Business Invariant Validation (Zod Type Validation & Integrity Checks)│ │
│  └───────────────────────────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Advanced Transformation Patterns

### 2.1 Currency Conversion Rules

Financial figures in SAP S/4HANA reside in various currency representations (Transaction Currency `TCURR`, Company Code Currency `LCURR`, and Group Currency `GCURR`). The Financial Analytics Platform requires normalized reporting in target enterprise currencies (e.g., `USD`, `EUR`, `GBP`).

```
┌───────────────────────────────────────────────────────────────────────────────────────┐
│                              CURRENCY CONVERSION FLOW                                 │
│                                                                                       │
│  Source Currency ──► Same as Target? ──► [YES] ──► Output Clean (No Conversion)       │
│                            │                                                          │
│                          [NO]                                                         │
│                            ▼                                                          │
│                 Extract Exchange Rate Source                                          │
│                 (SAP TCURR / ECB Feed / Bloomberg)                                    │
│                            │                                                          │
│                            ▼                                                          │
│                 Select Effective Rate Date                                            │
│                 (Posting Date ──Fallback──► Doc Date ──Fallback──► System Date)       │
│                            │                                                          │
│                            ▼                                                          │
│                 Direct Rate Available? ──► [YES] ──► Apply Rate                       │
│                            │                                                          │
│                          [NO]                                                         │
│                            ▼                                                          │
│                 Inverted Rate Available? ──► [YES] ──► Calculate (1 / Rate)           │
│                            │                                                          │
│                          [NO]                                                         │
│                            ▼                                                          │
│                 Triangulate via Base (USD/EUR) ──► [YES] ──► (RateA * RateB)          │
│                            │                                                          │
│                          [NO]                                                         │
│                            ▼                                                          │
│                 Historical Fallback Window (<= 5 Days) ──► [NO] ──► Hard Error (502)  │
│                            │                                                          │
│                          [YES]                                                        │
│                            ▼                                                          │
│                 Precision & Banker's Rounding (Half-Even)                             │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

#### Detailed Specification:
1. **Source Currency:** Extracted from SAP field (e.g., `WAERS`, `RWCUR`, `HWAER`). Validated against ISO 4217 3-letter currency standard.
2. **Target Currency:** Standardized reporting currency configured per analytics profile (Default: `USD`).
3. **Exchange Rate Source Hierarchy:**
   - Primary: SAP `TCURR` exchange rate table (Rate Type `M` - Standard Translation at Average Rate).
   - Secondary: European Central Bank (ECB) daily reference rates.
   - Tertiary: Market provider reference table (Bloomberg / Refinitiv).
4. **Exchange Rate Date Selection:**
   - Priority 1: SAP Posting Date (`BUDAT` / `PostingDate`).
   - Priority 2: SAP Document Date (`BLDAT` / `DocumentDate`) if posting date exchange rate is missing.
   - Priority 3: Previous valid business day (T-1 to T-5 lookback window).
5. **Handling Missing Exchange Rates:**
   - *Direct Inverse Lookup:* If `EUR->USD` rate exists but `USD->EUR` is requested, compute $R_{target} = \frac{1}{R_{inverse}}$.
   - *Triangulation:* If neither direct nor inverse pair exists, triangulate through `USD` or `EUR`:
     $$Rate(SRC \to TGT) = Rate(SRC \to USD) \times Rate(USD \to TGT)$$
   - *Tolerance Window:* Maximum 5 calendar days historical lookback with warning audit log.
   - *Unresolvable Missing Rate:* Terminate batch item, quarantine payload to Dead Letter Queue (DLQ), emit `CURRENCY_RATE_UNAVAILABLE` error.
6. **Rounding Rules:**
   - **Banker's Rounding (Round Half-Even):** Rounds half-way values to the nearest even integer, eliminating statistical accumulation bias over multi-million row aggregations.
   - Formula: IEEE 754 half-even rounding.
7. **Precision:**
   - Intermediate calculations: 8 decimal places ($10^{-8}$) to avoid fractional drift during chained triangulation.
   - Final analytics output: Coerced to ISO 4217 minor unit standard (2 decimals for `USD`, `EUR`, `GBP`; 0 decimals for `JPY`, `KRW`; 3 decimals for `BHD`, `KWD`).
8. **Error Handling & Safeguards:**
   - **Rate Anomaly & Drift Check:** Rate deviation $> \pm 15\%$ against the 30-day moving average triggers audit alert `CURRENCY_RATE_VOLATILITY_WARNING`.
   - **Zero or Negative Rate:** Rejects record immediately with `INVALID_EXCHANGE_RATE`.

---

### 2.2 Hierarchy Flattening Algorithm

SAP S/4HANA maintains master data and organizational structures (Cost Center Hierarchies `SETHEADER`/`SETNODE`, Profit Center Trees, Financial Statement Versions `FSV`, and GL Account Groups) as recursive parent-child nested trees. Downstream analytical engines require denormalized, flattened representations with level-depth markers and materialized path lineage.

```
┌───────────────────────────────────────────────────────────────────────────────────────┐
│                             HIERARCHY FLATTENING PIPELINE                             │
│                                                                                       │
│   SAP Nested Nodes (SETNODE)                 Denormalized Analytical Node Table       │
│   ┌────────────────────────┐                 ┌──────────────────────────────────────┐ │
│   │ [ROOT] Global Corp     │                 │ NodeID  Parent  Level  Path          │ │
│   │   ├── [EMEA] Europe    │  Flattening     ├──────────────────────────────────────┤ │
│   │   │    └── [DE] Germany│  ────────────►  │ ROOT    NULL    1      /ROOT         │ │
│   │   │         └── CC_01  │  Algorithm      │ EMEA    ROOT    2      /ROOT/EMEA    │ │
│   │   └── [AMER] Americas  │                 │ DE      EMEA    3      /ROOT/EMEA/DE │ │
│   │        └── [US] USA    │                 │ CC_01   DE      4      /.../DE/CC_01 │ │
│   └────────────────────────┘                 └──────────────────────────────────────┘ │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

#### Detailed Specification:
1. **Root Identification:**
   - Identify nodes where `parentId IS NULL`, `parentId == ""`, or self-referencing nodes where `nodeId == parentId`.
   - Support multiple roots by creating a virtual global anchor node `_ROOT_`.
2. **Recursive Traversal Strategy:**
   - Iterative Depth-First Search (DFS) using an explicit traversal stack with node metadata `{ id, parentId, depth, path, ancestors }`.
3. **Level Generation:**
   - Root is assigned `level = 1`.
   - Each child level is computed as $Level_{child} = Level_{parent} + 1$.
   - Explicit column level projections: `level1Id`, `level2Id`, `level3Id`, `level4Id`, `level5Id` populated for high-speed SQL analytics rollups.
4. **Path Construction:**
   - Materialized breadcrumb string path: `/ROOT/EMEA/GERMANY/CC_FIN_01`.
   - Materialized ID path: `[ "ROOT", "EMEA", "DE", "CC_FIN_01" ]`.
5. **Missing-Parent Handling (Orphan Nodes):**
   - If a node specifies a `parentId` not present in the master set, the node is re-parented to a virtual node `_UNASSIGNED_` at `level = 2`.
   - Emits structured audit log `ORPHAN_HIERARCHY_NODE_DETECTED`.
6. **Circular-Reference & Loop Prevention:**
   - Maintained visited set: $V = \{ id_1, id_2, \dots \}$.
   - Before recursing into child node $C$, verify $C \notin Ancestors(P)$.
   - If a loop is detected ($C \in Ancestors(P)$):
     - Break the edge $P \to C$.
     - Re-route node $C$ to `_CIRCULAR_DETACHED_` container.
     - Emit error code `CIRCULAR_HIERARCHY_LOOP_BROKEN`.
7. **Maximum Depth Handling:**
   - Configurable depth limit: `MAX_HIERARCHY_DEPTH = 10`.
   - Nodes exceeding level 10 are capped, marked with `isLeaf = true, depthExceeded = true`, and logged under `HIERARCHY_DEPTH_EXCEEDED`.

---

### 2.3 Fiscal-to-Calendar Period Mapping

SAP S/4HANA systems utilize Fiscal Year Variants (e.g., `K4` for calendar year, `V3` for April–March fiscal year, `V6` for July–June fiscal year) alongside Special Periods (`013`–`016`) for year-end audit adjustments. The Analytics platform requires normalized Gregorian calendar months and quarters.

```
┌───────────────────────────────────────────────────────────────────────────────────────┐
│                        FISCAL-TO-CALENDAR TRANSLATION MATRIX                          │
│                                                                                       │
│  SAP S/4HANA Input:                                                                   │
│  - Fiscal Year Variant: V3 (April 1 to March 31)                                      │
│  - Posting Fiscal Year: 2025                                                          │
│  - Fiscal Period:       001 (April 2025)                                              │
│                                                                                       │
│  Translation Logic:                                                                   │
│  ┌───────────────┬───────────────┬────────────────┬──────────────────┬──────────────┐ │
│  │ SAP Period    │ Calendar Date │ Calendar Month │ Calendar Quarter │ Cal. Year    │ │
│  ├───────────────┼───────────────┼────────────────┼──────────────────┼──────────────┤ │
│  │ Period 001    │ 2025-04-15    │ 2025-04        │ Q2               │ 2025         │ │
│  │ Period 009    │ 2025-12-10    │ 2025-12        │ Q4               │ 2025         │ │
│  │ Period 010    │ 2026-01-20    │ 2026-01        │ Q1               │ 2026 (+1 yr) │ │
│  │ Period 012    │ 2026-03-31    │ 2026-03        │ Q1               │ 2026 (+1 yr) │ │
│  │ Period 013-16 │ Special Audit │ 2026-03 (Adj)  │ Q1 (Special Adj) │ 2026 (+1 yr) │ │
│  └───────────────┴───────────────┴────────────────┴──────────────────┴──────────────┘ │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

#### Detailed Specification:
1. **Fiscal Year Variant Identification:**
   - Extracted from SAP Company Code configuration (`T001-PERIV`).
   - Supported Variants:
     - `K4`: Calendar Year (12 periods = Jan–Dec, 4 special periods).
     - `V3`: April 1 – March 31 (12 periods, 4 special periods).
     - `V6`: July 1 – June 30 (12 periods, 4 special periods).
     - `V9`: October 1 – September 30 (12 periods, 4 special periods).
2. **Fiscal Period Identification:**
   - Standard Periods: `001` through `012`.
   - Special Periods: `013`, `014`, `015`, `016` (used for balance sheet closing, tax adjustments, auditor entries).
3. **Calendar Month & Quarter Mapping:**
   - Standard period translated to target Gregorian month string `YYYY-MM` and date range `[startDate, endDate]`.
   - Quarter mapped into ISO quarter enum: `Q1` (Jan–Mar), `Q2` (Apr–Jun), `Q3` (Jul–Sep), `Q4` (Oct–Dec).
4. **Fiscal / Calendar Year Boundary Shift:**
   - For non-calendar variants (e.g. `V3` April–March):
     - Periods `001` through `009` (Apr–Dec) $\implies CalendarYear = FiscalYear$.
     - Periods `010` through `012` (Jan–Mar) $\implies CalendarYear = FiscalYear + 1$.
5. **Special Periods Handling (`013`–`016`):**
   - Mapped to the final calendar month of the respective fiscal year (e.g., for `V3`, March of $FY+1$).
   - Tagged with boolean flag `isSpecialPeriodAdjustment = true` and `specialPeriodCode = "013"`.
6. **Leap-Year Considerations:**
   - Dynamic calculation of February month-end date:
     $$IsLeapYear(Y) = (Y \pmod 4 == 0 \land Y \pmod{100} \neq 0) \lor (Y \pmod{400} == 0)$$
   - February period end date evaluates to `2024-02-29` vs `2025-02-28`.
7. **Invalid Period Handling:**
   - If period is outside `001`..`016` or non-numeric (e.g. `000` or `999`), rejects record with `INVALID_FISCAL_PERIOD` error.

---

## 3. Comprehensive Field Mappings (58 Mappings)

### Summary of Domains Covered:
1. **Domain 1: General Ledger / Journal Entries (FI-GL)** — `MAP-GL-001` to `MAP-GL-010` (10 Mappings)
2. **Domain 2: Accounts Payable (FI-AP)** — `MAP-AP-001` to `MAP-AP-008` (8 Mappings)
3. **Domain 3: Accounts Receivable (FI-AR)** — `MAP-AR-001` to `MAP-AR-008` (8 Mappings)
4. **Domain 4: Cost Center & Controlling (CO-OM)** — `MAP-CO-001` to `MAP-CO-008` (8 Mappings)
5. **Domain 5: Sales Orders (SD-SO)** — `MAP-SO-001` to `MAP-SO-008` (8 Mappings, includes Revenue Recognition)
6. **Domain 6: Fixed Assets (FI-AA)** — `MAP-FA-001` to `MAP-FA-008` (8 Mappings, includes Depreciation Method)
7. **Domain 7: Bank Statements & Cash Management (FI-BL)** — `MAP-BS-001` to `MAP-BS-008` (8 Mappings, includes Statement Normalization)

---

### Domain 1: General Ledger & Journal Entries (FI-GL)

| Mapping ID | Source Field | Target Field | Source DT | Target DT | Transformation Logic | Validation Rule | Example In ➔ Out | Error Behaviour |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **MAP-GL-001** | `ACDOCA.BUKRS` | `fact_gl.company_code` | `CHAR(4)` | `VARCHAR(4)` | Trim whitespace, uppercase string. | Must match regex `^[A-Z0-9]{1,4}$`. | `" 1000 "` ➔ `"1000"` | Reject record (`ERR_INVALID_COMPANY_CODE`) |
| **MAP-GL-002** | `ACDOCA.BELNR` | `fact_gl.document_number` | `CHAR(10)` | `VARCHAR(10)` | Zero-pad left to 10 digits if numeric; trim string. | Numeric string length $\le 10$. | `"450012"` ➔ `"0000450012"` | Reject record (`ERR_INVALID_DOC_NUM`) |
| **MAP-GL-003** | `ACDOCA.GJAHR` | `fact_gl.fiscal_year` | `NUMC(4)` | `INTEGER` | Parse integer string. | Must be valid year between 1990 and 2099. | `"2025"` ➔ `2025` | Reject record (`ERR_INVALID_FISCAL_YEAR`) |
| **MAP-GL-004** | `ACDOCA.DOCLN` | `fact_gl.line_item_number` | `NUMC(6)` | `INTEGER` | Coerce NUMC to 1-based integer index. | Positive integer $> 0$. | `"000001"` ➔ `1` | Reject record (`ERR_INVALID_LINE_ITEM`) |
| **MAP-GL-005** | `ACDOCA.RACCT` | `fact_gl.gl_account_number` | `CHAR(10)` | `VARCHAR(20)` | Remove leading zeros for analytics display; maintain raw in metadata. | Must not be empty. | `"0000400000"` ➔ `"400000"` | Reject record (`ERR_EMPTY_GL_ACCOUNT`) |
| **MAP-GL-006** | `ACDOCA.WSL` | `fact_gl.amount_txn_currency` | `CURR(23,2)` | `DECIMAL(18,2)` | Decimal casting, preserving sign. | Numeric value. | `12500.50` ➔ `12500.50` | Default to `0.00`, warn |
| **MAP-GL-007** | `ACDOCA.RWCUR` | `fact_gl.txn_currency_code` | `CUKY(5)` | `VARCHAR(3)` | Trim whitespace, validate against ISO 4217. | Valid ISO 4217 currency. | `"USD "` ➔ `"USD"` | Reject record (`ERR_INVALID_CURRENCY`) |
| **MAP-GL-008** | `ACDOCA.DRCRK` | `fact_gl.debit_credit_indicator` | `CHAR(1)` | `VARCHAR(6)` | Map `'S'` ➔ `'DEBIT'`, `'H'` ➔ `'CREDIT'`. | Must be `'S'` or `'H'`. | `'S'` ➔ `"DEBIT"` | Reject record (`ERR_INVALID_DRCR_CODE`) |
| **MAP-GL-009** | `ACDOCA.BUDAT` | `fact_gl.posting_date` | `DATS(8)` | `DATE` | Parse `YYYYMMDD` format to ISO-8601 date `YYYY-MM-DD`. | Valid Gregorian calendar date. | `"20250415"` ➔ `"2025-04-15"` | Reject record (`ERR_INVALID_POSTING_DATE`) |
| **MAP-GL-010** | `ACDOCA.BKTXT` | `fact_gl.header_text` | `CHAR(25)` | `VARCHAR(100)` | Sanitize control characters, trim whitespace. | Max length 100 chars. | `"Accrual Q2 2025 "` ➔ `"Accrual Q2 2025"` | Default to `NULL` |

---

### Domain 2: Accounts Payable (FI-AP)

| Mapping ID | Source Field | Target Field | Source DT | Target DT | Transformation Logic | Validation Rule | Example In ➔ Out | Error Behaviour |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **MAP-AP-001** | `LFA1.LIFNR` | `dim_vendor.vendor_id` | `CHAR(10)` | `VARCHAR(20)` | Strip leading zeros, prefix with `'VEND-'`. | Vendor ID not empty. | `"0000100523"` ➔ `"VEND-100523"` | Reject record (`ERR_INVALID_VENDOR_ID`) |
| **MAP-AP-002** | `LFA1.NAME1` | `dim_vendor.vendor_name` | `CHAR(35)` | `VARCHAR(100)` | Trim whitespace, decode HTML entities. | Length $1..100$. | `"ACME Supplies Inc. "` ➔ `"ACME Supplies Inc."` | Default to `"UNKNOWN VENDOR"` |
| **MAP-AP-003** | `RBKP.XBLNR` | `fact_ap.vendor_invoice_ref` | `CHAR(16)` | `VARCHAR(50)` | Trim whitespace. | Alphanumeric string. | `"INV-2025-0988"` ➔ `"INV-2025-0988"` | Default to `NULL` |
| **MAP-AP-004** | `RBKP.RMWWR` | `fact_ap.gross_invoice_amount`| `CURR(13,2)` | `DECIMAL(18,2)` | Coerce to 2-decimal floating decimal. | Non-negative numeric. | `4500.00` ➔ `4500.00` | Reject record (`ERR_INVALID_AP_AMOUNT`) |
| **MAP-AP-005** | `RBKP.WMWST` | `fact_ap.tax_amount` | `CURR(13,2)` | `DECIMAL(18,2)` | Coerce to decimal. If null, default to `0.00`. | Non-negative numeric. | `855.00` ➔ `855.00` | Default to `0.00` |
| **MAP-AP-006** | `RBKP.ZTERM` | `dim_vendor.payment_terms_code`| `CHAR(4)` | `VARCHAR(10)` | Uppercase code lookup. | Standard SAP payment term code. | `"NT30"` ➔ `"NT30"` | Default to `"IMMEDIATE"` |
| **MAP-AP-007** | `RBKP.ZFBDT` | `fact_ap.due_date_baseline` | `DATS(8)` | `DATE` | Parse `YYYYMMDD` to ISO-8601 Date. | Valid calendar date. | `"20250501"` ➔ `"2025-05-01"` | Default to Document Date |
| **MAP-AP-008** | `RBKP.RBSTAT` | `fact_ap.invoice_status` | `CHAR(1)` | `VARCHAR(20)` | Enum map: `'5'` ➔ `'POSTED'`, `'A'` ➔ `'PARKED'`, `'B'` ➔ `'HELD'`. | Valid SAP status code. | `'5'` ➔ `"POSTED"` | Default to `"UNKNOWN"` |

---

### Domain 3: Accounts Receivable (FI-AR)

| Mapping ID | Source Field | Target Field | Source DT | Target DT | Transformation Logic | Validation Rule | Example In ➔ Out | Error Behaviour |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **MAP-AR-001** | `KNA1.KUNNR` | `dim_customer.customer_id` | `CHAR(10)` | `VARCHAR(20)` | Strip leading zeros, prefix `'CUST-'`. | Customer ID not empty. | `"0000045100"` ➔ `"CUST-45100"` | Reject record (`ERR_INVALID_CUSTOMER_ID`) |
| **MAP-AR-002** | `KNA1.NAME1` | `dim_customer.customer_name` | `CHAR(35)` | `VARCHAR(100)` | Clean and sanitize string. | Length $1..100$. | `"Global Logistics Corp "` ➔ `"Global Logistics Corp"` | Default to `"UNKNOWN CUSTOMER"` |
| **MAP-AR-003** | `BSID.DMBTR` | `fact_ar.open_amount_loc_curr` | `CURR(13,2)` | `DECIMAL(18,2)` | Decimal parse, signed according to debit/credit. | Numeric value. | `18500.75` ➔ `18500.75` | Reject record (`ERR_INVALID_AR_AMOUNT`) |
| **MAP-AR-004** | `BSID.ZFBDT` | `fact_ar.net_due_date` | `DATS(8)` | `DATE` | Add payment term days to baseline date. | Valid calendar date. | `"20250615"` ➔ `"2025-06-15"` | Default to Posting Date + 30d |
| **MAP-AR-005** | `BSID.MANSP` | `fact_ar.dunning_block_code` | `CHAR(1)` | `VARCHAR(10)` | Map block code; if blank ➔ `'NONE'`. | Alphanumeric char. | `"A"` ➔ `"A"` | Default to `"NONE"` |
| **MAP-AR-006** | `BSID.MAHNS` | `fact_ar.dunning_level` | `NUMC(1)` | `INTEGER` | Coerce integer; default 0. | Integer between 0 and 9. | `"3"` ➔ `3` | Default to `0` |
| **MAP-AR-007** | `BSID.KKBER` | `dim_customer.credit_control_area`| `CHAR(4)` | `VARCHAR(10)` | Trim string, uppercase. | 4-character code. | `"US01"` ➔ `"US01"` | Default to `"DEFAULT"` |
| **MAP-AR-008** | `BSID.AUGBL` | `fact_ar.clearing_document` | `CHAR(10)` | `VARCHAR(10)` | Zero-pad left; if empty ➔ `NULL`. | 10-digit doc num or empty. | `""` ➔ `null` | Default to `NULL` |

---

### Domain 4: Cost Center & Controlling (CO-OM)

| Mapping ID | Source Field | Target Field | Source DT | Target DT | Transformation Logic | Validation Rule | Example In ➔ Out | Error Behaviour |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **MAP-CO-001** | `CSKS.KOSTL` | `dim_cost_center.cost_center_code` | `CHAR(10)` | `VARCHAR(20)` | Strip leading zeros, uppercase. | Must match regex `^[A-Z0-9_-]+$`. | `"0000CC1001"` ➔ `"CC1001"` | Reject record (`ERR_INVALID_COST_CENTER`) |
| **MAP-CO-002** | `CSKS.KOKRS` | `dim_cost_center.controlling_area` | `CHAR(4)` | `VARCHAR(4)` | Trim and uppercase. | 4-character controlling area. | `"1000"` ➔ `"1000"` | Reject record (`ERR_INVALID_CO_AREA`) |
| **MAP-CO-003** | `CSKU.KTEXT` | `dim_cost_center.cost_center_name` | `CHAR(20)` | `VARCHAR(50)` | Trim whitespace, clean string. | Length $\le 50$. | `"Finance Operations "` ➔ `"Finance Operations"` | Default to `"UNNAMED COST CENTER"` |
| **MAP-CO-004** | `CSKS.PRCTR` | `dim_cost_center.profit_center_id`| `CHAR(10)` | `VARCHAR(20)` | Strip leading zeros. | Profit center ID string. | `"000000PC01"` ➔ `"PC01"` | Default to `NULL` |
| **MAP-CO-005** | `COEP.WTGBTR` | `fact_cost.controlling_amount` | `CURR(15,2)` | `DECIMAL(18,2)` | Signed decimal coercion. | Numeric value. | `-3200.00` ➔ `-3200.00` | Default to `0.00` |
| **MAP-CO-006** | `COEP.KSTAR` | `fact_cost.cost_element_code` | `CHAR(10)` | `VARCHAR(20)` | Remove leading zeros. | Cost element code not empty. | `"0000600100"` ➔ `"600100"` | Reject record (`ERR_INVALID_COST_ELEMENT`) |
| **MAP-CO-007** | `COEP.MEINB` | `fact_cost.unit_of_measure` | `UNIT(3)` | `VARCHAR(10)` | ISO unit of measure code translation (e.g. `'ST'` ➔ `'PCE'`). | Valid ISO UOM string. | `"ST"` ➔ `"PCE"` | Default to `"EA"` |
| **MAP-CO-008** | `CSKS.KHINR` | `dim_cost_center.hierarchy_area` | `CHAR(12)` | `VARCHAR(50)` | Materialized hierarchy path lookup from hierarchy table. | Hierarchy group code. | `"H_CORP_FIN"` ➔ `"CORP/FINANCE"` | Default to `"UNASSIGNED"` |

---

### Domain 5: Sales Orders (SD-SO)

| Mapping ID | Source Field | Target Field | Source DT | Target DT | Transformation Logic | Validation Rule | Example In ➔ Out | Error Behaviour |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **MAP-SO-001** | `VBAK.VBELN` | `fact_sales_order.order_number` | `CHAR(10)` | `VARCHAR(20)` | Zero-pad left to 10 characters; prefix `'SO-'`. | Alphanumeric string $\le 20$. | `"800124"` ➔ `"SO-0000800124"` | Reject record (`ERR_INVALID_SO_NUMBER`) |
| **MAP-SO-002** | `VBAK.AUART` | `fact_sales_order.order_type` | `CHAR(4)` | `VARCHAR(10)` | Trim and uppercase; lookup standardized category. | 4-character SAP doc type. | `"OR "` ➔ `"STANDARD_ORDER"` | Default to `"STANDARD"` |
| **MAP-SO-003** | `VBAP.POSNR` | `fact_sales_order.item_position`| `NUMC(6)` | `INTEGER` | Convert NUMC string to 1-based integer. | Positive integer $> 0$. | `"000010"` ➔ `10` | Reject record (`ERR_INVALID_SO_ITEM`) |
| **MAP-SO-004** | `VBAP.MATNR` | `fact_sales_order.material_sku` | `CHAR(18)` | `VARCHAR(40)` | Remove leading zeros; trim whitespace. | Non-empty material identifier. | `"000000000010045099"` ➔ `"10045099"` | Reject record (`ERR_EMPTY_MATERIAL_SKU`) |
| **MAP-SO-005** | `VBAP.NETWR` | `fact_sales_order.net_item_amount`| `CURR(15,2)` | `DECIMAL(18,2)` | Float parsing with 2-decimal precision. | Non-negative numeric value. | `8499.95` ➔ `8499.95` | Reject record (`ERR_INVALID_SO_AMOUNT`) |
| **MAP-SO-006** | `VBAP.KWMENG` | `fact_sales_order.order_quantity` | `QUAN(13,3)` | `DECIMAL(14,3)` | Decimal parse preserving 3 fractional digits. | Numeric $> 0$. | `150.000` ➔ `150.000` | Reject record (`ERR_INVALID_SO_QUANTITY`) |
| **MAP-SO-007** | `VBAK.VKORG` | `fact_sales_order.sales_org_code` | `CHAR(4)` | `VARCHAR(10)` | Trim and uppercase. | 4-char sales organization code. | `"1010"` ➔ `"1010"` | Reject record (`ERR_INVALID_SALES_ORG`) |
| **MAP-SO-008** | `VBAK.GBSTK` / `VBAK.RRSTA` | `fact_sales_order.revenue_recognition_stage` | `CHAR(1)` | `VARCHAR(30)` | **Revenue Recognition Stage Normalization:**<br>Map SAP overall status & revenue recognition flags:<br>• `'A'` ➔ `'CONTRACT_ESTABLISHED'`<br>• `'B'` ➔ `'PERFORMANCE_OBLIGATION_PENDING'`<br>• `'C'` ➔ `'REVENUE_RECOGNIZED'`<br>• `'D'` ➔ `'REVENUE_REVERSED'`<br>• `' '` (Blank) ➔ `'NOT_APPLICABLE'` | Must resolve to standard IFRS 15 / ASC 606 revenue stage enum. | `'C'` ➔ `"REVENUE_RECOGNIZED"` | Default to `"CONTRACT_ESTABLISHED"` |

---

### Domain 6: Fixed Assets (FI-AA)

| Mapping ID | Source Field | Target Field | Source DT | Target DT | Transformation Logic | Validation Rule | Example In ➔ Out | Error Behaviour |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **MAP-FA-001** | `ANLA.ANLN1` | `dim_asset.main_asset_number` | `CHAR(12)` | `VARCHAR(20)` | Strip leading zeros, prefix `'ASSET-'`. | Asset number not empty. | `"000000100420"` ➔ `"ASSET-100420"` | Reject record (`ERR_INVALID_ASSET_NUM`) |
| **MAP-FA-002** | `ANLA.ANLN2` | `dim_asset.asset_sub_number` | `CHAR(4)` | `VARCHAR(4)` | Zero-pad left to 4 digits. | 4-digit sub-number. | `"0"` ➔ `"0000"` | Default to `"0000"` |
| **MAP-FA-003** | `ANLA.TXT50` | `dim_asset.asset_description` | `CHAR(50)` | `VARCHAR(100)` | Trim whitespace and clean special characters. | Length $\le 100$. | `"MacBook Pro 16in M3 Max "` ➔ `"MacBook Pro 16in M3 Max"` | Default to `"UNNAMED ASSET"` |
| **MAP-FA-004** | `ANLA.AKTIV` | `dim_asset.capitalization_date` | `DATS(8)` | `DATE` | Parse `YYYYMMDD` to ISO-8601 date. | Valid calendar date. | `"20240115"` ➔ `"2024-01-15"` | Reject record (`ERR_INVALID_CAP_DATE`) |
| **MAP-FA-005** | `ANLC.KANSW` | `fact_asset.acquisition_cost` | `CURR(13,2)` | `DECIMAL(18,2)` | Float parsing with 2-decimal precision. | Non-negative numeric value. | `4500.00` ➔ `4500.00` | Reject record (`ERR_INVALID_ACQ_COST`) |
| **MAP-FA-006** | `ANLC.KNAFA` | `fact_asset.accumulated_depreciation`| `CURR(13,2)` | `DECIMAL(18,2)` | Float parse, ensure signed value. | Numeric value. | `-1500.00` ➔ `-1500.00` | Default to `0.00` |
| **MAP-FA-007** | `ANLA.DEAKT` | `dim_asset.deactivation_date` | `DATS(8)` | `DATE` | Parse `YYYYMMDD`; if `00000000` ➔ `NULL`. | Valid date or `NULL`. | `"00000000"` ➔ `null` | Default to `NULL` |
| **MAP-FA-008** | `ANLB.AFASL` | `dim_asset.depreciation_method` | `CHAR(4)` | `VARCHAR(30)` | **Depreciation Method Normalization:**<br>Map SAP 4-character depreciation key to GAAP/IFRS method:<br>• `'LINR'` / `'LINA'` ➔ `'STRAIGHT_LINE'`<br>• `'DG20'` / `'DG25'` ➔ `'DECLINING_BALANCE'`<br>• `'STPO'` ➔ `'SUM_OF_YEARS_DIGITS'`<br>• `'UNIT'` ➔ `'UNITS_OF_PRODUCTION'`<br>• `'MANU'` ➔ `'MANUAL_DEPRECIATION'`<br>• `'0000'` / `'NONE'` ➔ `'NO_DEPRECIATION'` | Must resolve to standard financial depreciation method enum. | `"LINR"` ➔ `"STRAIGHT_LINE"` | Default to `"STRAIGHT_LINE"` |

---

### Domain 7: Bank Statements & Cash Management (FI-BL)

| Mapping ID | Source Field | Target Field | Source DT | Target DT | Transformation Logic | Validation Rule | Example In ➔ Out | Error Behaviour |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **MAP-BS-001** | `FEBKO.KUKEY` | `fact_bank_stmt.statement_short_key`| `NUMC(8)` | `VARCHAR(20)` | Zero-pad left; prefix `'BS-'`. | Non-empty short key. | `"00124500"` ➔ `"BS-00124500"` | Reject record (`ERR_INVALID_STMT_KEY`) |
| **MAP-BS-002** | `FEBKO.HBKID` | `dim_bank.house_bank_id` | `CHAR(5)` | `VARCHAR(10)` | Trim and uppercase. | 5-char bank identifier. | `"CITI1"` ➔ `"CITI1"` | Reject record (`ERR_INVALID_HOUSE_BANK`) |
| **MAP-BS-003** | `FEBKO.HKTID` | `dim_bank.account_id` | `CHAR(5)` | `VARCHAR(10)` | Trim and uppercase. | 5-char bank account key. | `"USD01"` ➔ `"USD01"` | Reject record (`ERR_INVALID_BANK_ACCT`) |
| **MAP-BS-004** | `FEBKO.AZDAT` | `fact_bank_stmt.statement_date` | `DATS(8)` | `DATE` | Parse `YYYYMMDD` to ISO-8601 date. | Valid calendar date. | `"20250630"` ➔ `"2025-06-30"` | Reject record (`ERR_INVALID_STMT_DATE`) |
| **MAP-BS-005** | `FEBKO.SSALDO`| `fact_bank_stmt.opening_balance` | `CURR(13,2)` | `DECIMAL(18,2)` | Parse decimal, preserve sign. | Numeric value. | `1520450.80` ➔ `1520450.80` | Default to `0.00` |
| **MAP-BS-006** | `FEBKO.ESALDO`| `fact_bank_stmt.closing_balance` | `CURR(13,2)` | `DECIMAL(18,2)` | Parse decimal, preserve sign. | Numeric value. | `1685300.25` ➔ `1685300.25` | Reject record (`ERR_INVALID_BALANCE`) |
| **MAP-BS-007** | `FEBEP.KWERT` | `fact_bank_stmt.transaction_amount` | `CURR(13,2)` | `DECIMAL(18,2)` | Signed amount according to debit/credit indicator. | Numeric value. | `-4500.00` ➔ `-4500.00` | Reject record (`ERR_INVALID_TXN_AMOUNT`) |
| **MAP-BS-008** | `FEBKO.ANWND` / `FEBKO.VGTYP` | `fact_bank_stmt.statement_format_type` | `CHAR(4)` | `VARCHAR(30)` | **Statement Format Normalization:**<br>Map SAP electronic bank statement (EBS) format identifier to ISO / modern banking standard:<br>• `'0001'` / `'MT940'` ➔ `'SWIFT_MT940'`<br>• `'0002'` / `'CAMT'` ➔ `'ISO20022_CAMT053'`<br>• `'0003'` / `'BAI2'` ➔ `'BAI2_NORTH_AMERICA'`<br>• `'0004'` / `'MULT'` ➔ `'MULTICASH'`<br>• `'0005'` / `'OFX'` ➔ `'OPEN_FINANCIAL_EXCHANGE'` | Must resolve to recognized electronic statement standard enum. | `"MT940"` ➔ `"SWIFT_MT940"` | Default to `"ISO20022_CAMT053"` |

---

## 4. Total Field Mapping Count Verification

$$\text{Total Field Mappings} = 10 (\text{FI-GL}) + 8 (\text{FI-AP}) + 8 (\text{FI-AR}) + 8 (\text{CO-OM}) + 8 (\text{SD-SO}) + 8 (\text{FI-AA}) + 8 (\text{FI-BL}) = \mathbf{58 \text{ Mappings}}$$

All 58 mappings contain:
- Mapping ID (`MAP-XX-YYY`)
- Domain
- Source system (`SAP S/4HANA`)
- Source entity / table
- Source field
- Target system (`Financial Analytics Platform`)
- Target entity
- Target field
- Source datatype
- Target datatype
- Transformation logic
- Validation rule
- Default/null handling
- Example input & output
- Error behaviour
