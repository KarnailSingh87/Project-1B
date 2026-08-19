import { DataQualityRuleDefinition } from './models';

export const DATA_QUALITY_RULES_REGISTRY: DataQualityRuleDefinition[] = [
  // ==========================================
  // Category 1: Null Checks (8 Rules)
  // ==========================================
  {
    ruleId: 'DQ-NULL-001',
    domain: 'General Ledger',
    entity: 'ACDOCA',
    fields: ['BUKRS'],
    ruleDescription: 'Company Code mandatory null check',
    category: 'NULL_CHECK',
    validationLogic: 'BUKRS IS NOT NULL AND TRIM(BUKRS) != ""',
    severity: 'P1',
    failureAction: 'Reject record & stage to DLQ',
    errorMapping: 'ERR-DQ-001',
    owner: 'Finance Integration Team'
  },
  {
    ruleId: 'DQ-NULL-002',
    domain: 'General Ledger',
    entity: 'ACDOCA',
    fields: ['BELNR'],
    ruleDescription: 'Accounting Document Number mandatory null check',
    category: 'NULL_CHECK',
    validationLogic: 'BELNR IS NOT NULL AND TRIM(BELNR) != ""',
    severity: 'P1',
    failureAction: 'Reject record & stage to DLQ',
    errorMapping: 'ERR-DQ-001',
    owner: 'Finance Integration Team'
  },
  {
    ruleId: 'DQ-NULL-003',
    domain: 'General Ledger',
    entity: 'ACDOCA',
    fields: ['GJAHR'],
    ruleDescription: 'Fiscal Year mandatory null check',
    category: 'NULL_CHECK',
    validationLogic: 'GJAHR IS NOT NULL AND LENGTH(TRIM(GJAHR)) == 4',
    severity: 'P1',
    failureAction: 'Reject record & stage to DLQ',
    errorMapping: 'ERR-DQ-001',
    owner: 'Finance Integration Team'
  },
  {
    ruleId: 'DQ-NULL-004',
    domain: 'Accounts Payable',
    entity: 'LFA1',
    fields: ['LIFNR'],
    ruleDescription: 'Vendor Number mandatory null check',
    category: 'NULL_CHECK',
    validationLogic: 'LIFNR IS NOT NULL AND TRIM(LIFNR) != ""',
    severity: 'P2',
    failureAction: 'Reject record & stage to DLQ',
    errorMapping: 'ERR-DQ-001',
    owner: 'AP Data Steward'
  },
  {
    ruleId: 'DQ-NULL-005',
    domain: 'Accounts Receivable',
    entity: 'KNA1',
    fields: ['KUNNR'],
    ruleDescription: 'Customer Number mandatory null check',
    category: 'NULL_CHECK',
    validationLogic: 'KUNNR IS NOT NULL AND TRIM(KUNNR) != ""',
    severity: 'P2',
    failureAction: 'Reject record & stage to DLQ',
    errorMapping: 'ERR-DQ-001',
    owner: 'AR Data Steward'
  },
  {
    ruleId: 'DQ-NULL-006',
    domain: 'Sales Orders',
    entity: 'VBAK',
    fields: ['VBELN'],
    ruleDescription: 'Sales Order Number mandatory null check',
    category: 'NULL_CHECK',
    validationLogic: 'VBELN IS NOT NULL AND TRIM(VBELN) != ""',
    severity: 'P2',
    failureAction: 'Reject record & stage to DLQ',
    errorMapping: 'ERR-DQ-001',
    owner: 'Sales Ops Data Steward'
  },
  {
    ruleId: 'DQ-NULL-007',
    domain: 'Fixed Assets',
    entity: 'ANLA',
    fields: ['ANLN1'],
    ruleDescription: 'Main Asset Number mandatory null check',
    category: 'NULL_CHECK',
    validationLogic: 'ANLN1 IS NOT NULL AND TRIM(ANLN1) != ""',
    severity: 'P2',
    failureAction: 'Reject record & stage to DLQ',
    errorMapping: 'ERR-DQ-001',
    owner: 'Asset Accounting Steward'
  },
  {
    ruleId: 'DQ-NULL-008',
    domain: 'Bank Statements',
    entity: 'FEBKO',
    fields: ['KUKEY'],
    ruleDescription: 'Bank Statement Key mandatory null check',
    category: 'NULL_CHECK',
    validationLogic: 'KUKEY IS NOT NULL AND TRIM(KUKEY) != ""',
    severity: 'P2',
    failureAction: 'Reject record & stage to DLQ',
    errorMapping: 'ERR-DQ-001',
    owner: 'Treasury Operations'
  },

  // ==========================================
  // Category 2: Format Validation (4 Rules)
  // ==========================================
  {
    ruleId: 'DQ-FMT-001',
    domain: 'General Ledger',
    entity: 'ACDOCA',
    fields: ['RWCUR'],
    ruleDescription: 'ISO 4217 Currency Code format check',
    category: 'FORMAT_VALIDATION',
    validationLogic: 'REGEX(RWCUR, "^[A-Z]{3}$")',
    severity: 'P2',
    failureAction: 'Reject record & stage to DLQ',
    errorMapping: 'ERR-DQ-002',
    owner: 'Global Master Data Team'
  },
  {
    ruleId: 'DQ-FMT-002',
    domain: 'General Ledger',
    entity: 'ACDOCA',
    fields: ['BUDAT'],
    ruleDescription: 'Posting Date ISO-8601 Date format check',
    category: 'FORMAT_VALIDATION',
    validationLogic: 'VALID_DATE(BUDAT, "YYYYMMDD")',
    severity: 'P2',
    failureAction: 'Reject record & stage to DLQ',
    errorMapping: 'ERR-DQ-001',
    owner: 'Finance Integration Team'
  },
  {
    ruleId: 'DQ-FMT-003',
    domain: 'Accounts Payable',
    entity: 'LFA1',
    fields: ['STCEG'],
    ruleDescription: 'Tax Number / VAT ID format check',
    category: 'FORMAT_VALIDATION',
    validationLogic: 'REGEX(STCEG, "^[A-Z0-9]{5,20}$")',
    severity: 'P3',
    failureAction: 'Warn & default to null',
    errorMapping: 'ERR-DQ-002',
    owner: 'Tax Compliance Steward'
  },
  {
    ruleId: 'DQ-FMT-004',
    domain: 'Fixed Assets',
    entity: 'ANLA',
    fields: ['AKTIV'],
    ruleDescription: 'Capitalization Date format check',
    category: 'FORMAT_VALIDATION',
    validationLogic: 'VALID_DATE(AKTIV, "YYYYMMDD")',
    severity: 'P2',
    failureAction: 'Reject record & stage to DLQ',
    errorMapping: 'ERR-DQ-001',
    owner: 'Asset Accounting Steward'
  },

  // ==========================================
  // Category 3: Range Checks (5 Rules)
  // ==========================================
  {
    ruleId: 'DQ-RNG-001',
    domain: 'General Ledger',
    entity: 'ACDOCA',
    fields: ['GJAHR'],
    ruleDescription: 'Fiscal Year allowable range check',
    category: 'RANGE_CHECK',
    validationLogic: '1990 <= INT(GJAHR) <= 2099',
    severity: 'P2',
    failureAction: 'Reject record & stage to DLQ',
    errorMapping: 'ERR-DQ-001',
    owner: 'Finance Integration Team'
  },
  {
    ruleId: 'DQ-RNG-002',
    domain: 'General Ledger',
    entity: 'ACDOCA',
    fields: ['POPER'],
    ruleDescription: 'Fiscal Period allowable range check',
    category: 'RANGE_CHECK',
    validationLogic: '1 <= INT(POPER) <= 16',
    severity: 'P2',
    failureAction: 'Reject record & stage to DLQ',
    errorMapping: 'ERR-DQ-001',
    owner: 'Finance Integration Team'
  },
  {
    ruleId: 'DQ-RNG-003',
    domain: 'Accounts Payable',
    entity: 'RBKP',
    fields: ['RMWWR'],
    ruleDescription: 'Gross Invoice Amount positive range check',
    category: 'RANGE_CHECK',
    validationLogic: 'RMWWR >= 0.00',
    severity: 'P2',
    failureAction: 'Reject record & stage to DLQ',
    errorMapping: 'ERR-DQ-001',
    owner: 'AP Data Steward'
  },
  {
    ruleId: 'DQ-RNG-004',
    domain: 'Accounts Receivable',
    entity: 'BSID',
    fields: ['MAHNS'],
    ruleDescription: 'Dunning Level range check',
    category: 'RANGE_CHECK',
    validationLogic: '0 <= INT(MAHNS) <= 9',
    severity: 'P3',
    failureAction: 'Default to 0 & log',
    errorMapping: 'ERR-DQ-001',
    owner: 'AR Data Steward'
  },
  {
    ruleId: 'DQ-RNG-005',
    domain: 'Sales Orders',
    entity: 'VBAP',
    fields: ['KWMENG'],
    ruleDescription: 'Sales Order Item Quantity positive range',
    category: 'RANGE_CHECK',
    validationLogic: 'KWMENG > 0.000',
    severity: 'P2',
    failureAction: 'Reject record & stage to DLQ',
    errorMapping: 'ERR-DQ-001',
    owner: 'Sales Ops Data Steward'
  },

  // ==========================================
  // Category 4: Referential Integrity Checks (4 Rules)
  // ==========================================
  {
    ruleId: 'DQ-REF-001',
    domain: 'General Ledger',
    entity: 'ACDOCA',
    fields: ['RACCT'],
    ruleDescription: 'GL Account referential integrity check',
    category: 'REFERENTIAL_INTEGRITY',
    validationLogic: 'RACCT IN dim_gl_account.account_id',
    severity: 'P2',
    failureAction: 'Trigger master sync & stage to DLQ',
    errorMapping: 'ERR-RECON-003',
    owner: 'Master Data Governance'
  },
  {
    ruleId: 'DQ-REF-002',
    domain: 'Cost Center',
    entity: 'CSKS',
    fields: ['KOSTL'],
    ruleDescription: 'Cost Center master referential integrity check',
    category: 'REFERENTIAL_INTEGRITY',
    validationLogic: 'KOSTL IN dim_cost_center.cost_center_code',
    severity: 'P2',
    failureAction: 'Trigger master sync & stage to DLQ',
    errorMapping: 'ERR-RECON-003',
    owner: 'Controlling Data Steward'
  },
  {
    ruleId: 'DQ-REF-003',
    domain: 'Accounts Payable',
    entity: 'RBKP',
    fields: ['LIFNR'],
    ruleDescription: 'Vendor referential integrity check',
    category: 'REFERENTIAL_INTEGRITY',
    validationLogic: 'LIFNR IN dim_vendor.vendor_id',
    severity: 'P2',
    failureAction: 'Trigger master sync & stage to DLQ',
    errorMapping: 'ERR-RECON-003',
    owner: 'AP Data Steward'
  },
  {
    ruleId: 'DQ-REF-004',
    domain: 'Accounts Receivable',
    entity: 'BSID',
    fields: ['KUNNR'],
    ruleDescription: 'Customer referential integrity check',
    category: 'REFERENTIAL_INTEGRITY',
    validationLogic: 'KUNNR IN dim_customer.customer_id',
    severity: 'P2',
    failureAction: 'Trigger master sync & stage to DLQ',
    errorMapping: 'ERR-RECON-003',
    owner: 'AR Data Steward'
  },

  // ==========================================
  // Category 5: Cross-Field Validation (3 Rules)
  // ==========================================
  {
    ruleId: 'DQ-XFD-001',
    domain: 'General Ledger',
    entity: 'ACDOCA',
    fields: ['DRCRK', 'WSL'],
    ruleDescription: 'Debit/Credit sign consistency check',
    category: 'CROSS_FIELD_VALIDATION',
    validationLogic: "IF DRCRK == 'S' THEN WSL >= 0 ELSE WSL <= 0",
    severity: 'P2',
    failureAction: 'Normalize sign & stage to DLQ',
    errorMapping: 'ERR-DQ-001',
    owner: 'Finance Integration Team'
  },
  {
    ruleId: 'DQ-XFD-002',
    domain: 'Accounts Payable',
    entity: 'RBKP',
    fields: ['RMWWR', 'WMWST'],
    ruleDescription: 'Tax Amount cannot exceed Gross Invoice Amount',
    category: 'CROSS_FIELD_VALIDATION',
    validationLogic: 'WMWST <= RMWWR',
    severity: 'P2',
    failureAction: 'Reject record & stage to DLQ',
    errorMapping: 'ERR-DQ-001',
    owner: 'Tax Compliance Steward'
  },
  {
    ruleId: 'DQ-XFD-003',
    domain: 'Bank Statements',
    entity: 'FEBKO',
    fields: ['SSALDO', 'ESALDO', 'FEBEP.KWERT'],
    ruleDescription: 'Statement balance mathematical continuity check',
    category: 'CROSS_FIELD_VALIDATION',
    validationLogic: 'ROUND(SSALDO + SUM(FEBEP.KWERT), 2) == ROUND(ESALDO, 2)',
    severity: 'P1',
    failureAction: 'Generate break report & stage to DLQ',
    errorMapping: 'ERR-RECON-002',
    owner: 'Treasury Operations'
  },

  // ==========================================
  // Category 6: Business Rules (2 Rules)
  // ==========================================
  {
    ruleId: 'DQ-BIZ-001',
    domain: 'General Ledger',
    entity: 'ACDOCA',
    fields: ['Items'],
    ruleDescription: 'Journal entry header balance zero-sum rule',
    category: 'BUSINESS_RULE',
    validationLogic: 'ROUND(SUM(DebitAmount) - SUM(CreditAmount), 2) == 0.00',
    severity: 'P1',
    failureAction: 'Reject document & stage to DLQ',
    errorMapping: 'ERR-DQ-001',
    owner: 'Financial Controller'
  },
  {
    ruleId: 'DQ-BIZ-002',
    domain: 'Fixed Assets',
    entity: 'ANLC',
    fields: ['KANSW', 'KNAFA'],
    ruleDescription: 'Accumulated depreciation cannot exceed acquisition cost',
    category: 'BUSINESS_RULE',
    validationLogic: 'ABS(KNAFA) <= KANSW',
    severity: 'P2',
    failureAction: 'Reject record & stage to DLQ',
    errorMapping: 'ERR-DQ-001',
    owner: 'Asset Accounting Steward'
  },

  // ==========================================
  // Category 7: Reconciliation Rules (2 Rules)
  // ==========================================
  {
    ruleId: 'DQ-RECON-001',
    domain: 'Cross-Domain',
    entity: 'BatchExecution',
    fields: ['RecordCounts'],
    ruleDescription: 'Source vs Target Record Count Reconciliation',
    category: 'RECONCILIATION',
    validationLogic: 'N_Target - N_Source == 0',
    severity: 'P2',
    failureAction: 'Generate break report & trigger investigation workflow',
    errorMapping: 'ERR-RECON-001',
    owner: 'Financial Operations'
  },
  {
    ruleId: 'DQ-RECON-002',
    domain: 'Cross-Domain',
    entity: 'BatchExecution',
    fields: ['PayloadHash', 'FinancialSums'],
    ruleDescription: 'Source vs Target Payload Hash & Checksum Reconciliation',
    category: 'RECONCILIATION',
    validationLogic: 'Hash_Target == Hash_Source AND Abs(Sum_Target - Sum_Source) == 0.00',
    severity: 'P2',
    failureAction: 'Generate break report & escalate to Data Steward',
    errorMapping: 'ERR-RECON-002',
    owner: 'Data Steward & Financial Controller'
  }
];
