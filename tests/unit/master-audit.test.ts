import { describe, it, expect } from 'vitest';
import { FIELD_MAPPINGS_REGISTRY } from '@/modules/transformation';
import { ERROR_TAXONOMY_REGISTRY } from '@/shared/errors';
import {
  DATA_QUALITY_RULES_REGISTRY,
  DASHBOARD_PANELS_REGISTRY,
  ALERT_RULES_REGISTRY,
  StructuredLogSchema
} from '@/modules/integration';

describe('FINAL COMPREHENSIVE REQUIREMENTS AUDIT (D3, D4, D5, D6)', () => {
  describe('D3 — Data Transformation Specification Audit', () => {
    it('1. Contains 50+ field mappings (Found: 58)', () => {
      expect(FIELD_MAPPINGS_REGISTRY.length).toBeGreaterThanOrEqual(50);
      expect(FIELD_MAPPINGS_REGISTRY.length).toBe(58);
    });

    it('2. Zero duplicate mapping IDs', () => {
      const ids = FIELD_MAPPINGS_REGISTRY.map((m) => m.mappingId);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('3. Sales Orders: 3+ mappings and Revenue Recognition stage mapping (MAP-SO-008)', () => {
      const soMappings = FIELD_MAPPINGS_REGISTRY.filter((m) => m.domain === 'SALES_ORDERS');
      expect(soMappings.length).toBeGreaterThanOrEqual(3);
      const revRec = FIELD_MAPPINGS_REGISTRY.find((m) => m.mappingId === 'MAP-SO-008');
      expect(revRec).toBeDefined();
      expect(revRec?.targetField).toBe('revenue_recognition_stage');
      expect(revRec?.transformationLogic).toContain('REVENUE_RECOGNIZED');
    });

    it('4. Fixed Assets: 3+ mappings and Depreciation Method mapping (MAP-FA-008)', () => {
      const faMappings = FIELD_MAPPINGS_REGISTRY.filter((m) => m.domain === 'FIXED_ASSETS');
      expect(faMappings.length).toBeGreaterThanOrEqual(3);
      const depMethod = FIELD_MAPPINGS_REGISTRY.find((m) => m.mappingId === 'MAP-FA-008');
      expect(depMethod).toBeDefined();
      expect(depMethod?.targetField).toBe('depreciation_method');
      expect(depMethod?.transformationLogic).toContain('STRAIGHT_LINE');
    });

    it('5. Bank Statements: 3+ mappings and Statement Format Normalisation (MAP-BS-008)', () => {
      const bsMappings = FIELD_MAPPINGS_REGISTRY.filter((m) => m.domain === 'BANK_STATEMENTS');
      expect(bsMappings.length).toBeGreaterThanOrEqual(3);
      const formatNorm = FIELD_MAPPINGS_REGISTRY.find((m) => m.mappingId === 'MAP-BS-008');
      expect(formatNorm).toBeDefined();
      expect(formatNorm?.targetField).toBe('statement_format_type');
      expect(formatNorm?.transformationLogic).toContain('SWIFT_MT940');
    });
  });

  describe('D4 — Error Handling & Retry Framework Audit', () => {
    it('1. Four top-level error classes present', () => {
      const classes = new Set(Object.values(ERROR_TAXONOMY_REGISTRY).map((e) => e.errorClass));
      expect(classes.has('TRANSIENT')).toBe(true);
      expect(classes.has('PERMANENT')).toBe(true);
      expect(classes.has('DATA_QUALITY')).toBe(true);
      expect(classes.has('SYSTEM')).toBe(true);
    });

    it('2. Mandatory Error 1: ERR-RECON-001 (Record count mismatch)', () => {
      const err = ERROR_TAXONOMY_REGISTRY['ERR-RECON-001'];
      expect(err).toBeDefined();
      expect(err.errorClass).toBe('DATA_QUALITY');
      expect(err.subCategory).toBe('Reconciliation');
      expect(err.isRetryable).toBe(false);
      expect(err.automatedAction).toContain('Generate break report');
      expect(err.automatedAction).toContain('Trigger investigation workflow');
    });

    it('3. Mandatory Error 2: ERR-RECON-002 (Checksum variance)', () => {
      const err = ERROR_TAXONOMY_REGISTRY['ERR-RECON-002'];
      expect(err).toBeDefined();
      expect(err.errorClass).toBe('DATA_QUALITY');
      expect(err.subCategory).toBe('Reconciliation');
      expect(err.isRetryable).toBe(false);
      expect(err.automatedAction).toContain('Generate break report');
      expect(err.automatedAction).toContain('Escalate to data steward');
    });

    it('4. Mandatory Error 3: ERR-RECON-003 (Referential integrity)', () => {
      const err = ERROR_TAXONOMY_REGISTRY['ERR-RECON-003'];
      expect(err).toBeDefined();
      expect(err.errorClass).toBe('DATA_QUALITY');
      expect(err.subCategory).toBe('Reconciliation');
      expect(err.isRetryable).toBe(false);
      expect(err.automatedAction).toContain('Identify missing master data');
      expect(err.automatedAction).toContain('Trigger master-data resync');
    });

    it('5. Mandatory Error 4: ERR-SYS-001 (Kafka broker unreachable) with Severity P1', () => {
      const err = ERROR_TAXONOMY_REGISTRY['ERR-SYS-001'];
      expect(err).toBeDefined();
      expect(err.errorClass).toBe('SYSTEM');
      expect(err.severity).toBe('P1');
      expect(err.automatedAction).toContain('Trigger circuit breaker');
      expect(err.automatedAction).toContain('Alert infrastructure team');
    });

    it('6. Mandatory Error 5: ERR-SYS-002 (Disk space below 10%)', () => {
      const err = ERROR_TAXONOMY_REGISTRY['ERR-SYS-002'];
      expect(err).toBeDefined();
      expect(err.errorClass).toBe('SYSTEM');
      expect(err.severity).toBe('P2');
      expect(err.automatedAction).toContain('Alert infrastructure');
      expect(err.automatedAction).toContain('Archive old logs');
      expect(err.automatedAction).toContain('Request expansion');
    });
  });

  describe('D5 — Reconciliation Logic & Data Quality Checks Audit', () => {
    it('1. Contains 25+ concrete Data Quality rules (Found: 28)', () => {
      expect(DATA_QUALITY_RULES_REGISTRY.length).toBeGreaterThanOrEqual(25);
      expect(DATA_QUALITY_RULES_REGISTRY.length).toBe(28);
    });

    it('2. Zero duplicate DQ rule IDs', () => {
      const ids = DATA_QUALITY_RULES_REGISTRY.map((r) => r.ruleId);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('3. Covers all 6 required DQ categories', () => {
      const categories = new Set(DATA_QUALITY_RULES_REGISTRY.map((r) => r.category));
      expect(categories.has('NULL_CHECK')).toBe(true);
      expect(categories.has('FORMAT_VALIDATION')).toBe(true);
      expect(categories.has('RANGE_CHECK')).toBe(true);
      expect(categories.has('REFERENTIAL_INTEGRITY')).toBe(true);
      expect(categories.has('CROSS_FIELD_VALIDATION')).toBe(true);
      expect(categories.has('BUSINESS_RULE')).toBe(true);
      expect(categories.has('RECONCILIATION')).toBe(true);
    });

    it('4. Reconciles D4 errors with D5 rules', () => {
      const countRule = DATA_QUALITY_RULES_REGISTRY.find((r) => r.ruleId === 'DQ-RECON-001');
      expect(countRule?.errorMapping).toBe('ERR-RECON-001');

      const checksumRule = DATA_QUALITY_RULES_REGISTRY.find((r) => r.ruleId === 'DQ-RECON-002');
      expect(checksumRule?.errorMapping).toBe('ERR-RECON-002');

      const refRule = DATA_QUALITY_RULES_REGISTRY.find((r) => r.ruleId === 'DQ-REF-001');
      expect(refRule?.errorMapping).toBe('ERR-RECON-003');
    });
  });

  describe('D6 — Monitoring & Alerting Dashboard Specification Audit', () => {
    it('1. Exactly 12 primary dashboard panels in registry', () => {
      expect(DASHBOARD_PANELS_REGISTRY.length).toBe(12);
      const ids = DASHBOARD_PANELS_REGISTRY.map((p) => p.panelId);
      expect(new Set(ids).size).toBe(12);
    });

    it('2. Structured JSON logging schema enforces correlation_id and mandatory fields', () => {
      const shape = StructuredLogSchema.shape;
      expect(shape.correlation_id).toBeDefined();
      expect(shape.timestamp).toBeDefined();
      expect(shape.level).toBeDefined();
      expect(shape.service_name).toBeDefined();
      expect(shape.environment).toBeDefined();
      expect(shape.component).toBeDefined();
      expect(shape.action).toBeDefined();
      expect(shape.job_id).toBeDefined();
      expect(shape.business_key).toBeDefined();
      expect(shape.duration_ms).toBeDefined();
      expect(shape.status).toBeDefined();
      expect(shape.error_details).toBeDefined();
      expect(shape.http_context).toBeDefined();
      expect(shape.actor).toBeDefined();
    });

    it('3. Contains 15+ concrete alert rules (Found: 16)', () => {
      expect(ALERT_RULES_REGISTRY.length).toBeGreaterThanOrEqual(15);
      expect(ALERT_RULES_REGISTRY.length).toBe(16);
    });

    it('4. Zero duplicate Alert IDs', () => {
      const ids = ALERT_RULES_REGISTRY.map((a) => a.alertId);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('5. P1 severity applied to Kafka broker unreachable (ALERT-01)', () => {
      const alert = ALERT_RULES_REGISTRY.find((a) => a.alertId === 'ALERT-01');
      expect(alert?.severity).toBe('P1');
      expect(alert?.sla).toBe('15 Mins');
      expect(alert?.notificationChannel).toContain('PagerDuty');
      expect(alert?.automatedAction).toContain('Trip circuit breaker');
    });
  });
});
