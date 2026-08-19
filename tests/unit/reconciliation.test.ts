import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ReconciliationEngine,
  DATA_QUALITY_RULES_REGISTRY
} from '@/modules/integration';
import { dlqService } from '@/modules/integration/dlq/dlq.service';

describe('D5 Reconciliation Logic & Data Quality Checks', () => {
  let engine: ReconciliationEngine;

  beforeEach(() => {
    engine = new ReconciliationEngine();
    vi.spyOn(dlqService, 'enqueue').mockResolvedValue('dlq-mock-id');
  });

  describe('Part 1 & 4 — Four Dimensions & Automated Reconciliation Workflow', () => {
    it('should reconcile batch successfully when all 4 dimensions match', async () => {
      const records = [
        { id: 'DOC-1', glAccount: '400000', costCenter: 'CC_100', netAmountUSD: 500 },
        { id: 'DOC-2', glAccount: '100000', costCenter: 'CC_100', netAmountUSD: -500 }
      ];

      const report = await engine.reconcileBatch({
        runId: 'RUN-1001',
        correlationId: 'CORR-1001',
        jobCode: 'SAP_GL_DAILY_SYNC',
        sourceRecords: records,
        targetRecords: records,
        startTimeMs: 1000,
        endTimeMs: 3000, // 2 seconds duration
        knownMasterDataKeys: {
          glAccounts: ['400000', '100000'],
          costCenters: ['CC_100']
        }
      });

      expect(report.status).toBe('RECONCILED');
      expect(report.metrics.sourceCount).toBe(2);
      expect(report.metrics.targetCount).toBe(2);
      expect(report.metrics.differenceCount).toBe(0);
      expect(report.metrics.controlSumDifferenceUSD).toBe(0.0);
      expect(report.dimensionResults.completeness.status).toBe('PASSED');
      expect(report.dimensionResults.accuracy.status).toBe('PASSED');
      expect(report.dimensionResults.timeliness.status).toBe('PASSED');
      expect(report.dimensionResults.consistency.status).toBe('PASSED');
      expect(report.exceptions.length).toBe(0);
    });
  });

  describe('Part 2 — Specific Reconciliation Conditions', () => {
    it('Condition 1: should detect Record Count Mismatch (ERR-RECON-001) and generate break report', async () => {
      const srcRecords = [{ id: '1' }, { id: '2' }, { id: '3' }];
      const tgtRecords = [{ id: '1' }, { id: '2' }]; // Missing 1 record

      const report = await engine.reconcileBatch({
        runId: 'RUN-1002',
        correlationId: 'CORR-1002',
        jobCode: 'SAP_GL_DAILY_SYNC',
        sourceRecords: srcRecords,
        targetRecords: tgtRecords,
        startTimeMs: 1000,
        endTimeMs: 2000
      });

      expect(report.status).toBe('UNRECONCILED');
      expect(report.dimensionResults.completeness.status).toBe('FAILED');
      expect(report.metrics.differenceCount).toBe(-1);

      const breakItem = report.exceptions.find((e) => e.errorId === 'ERR-RECON-001');
      expect(breakItem).toBeDefined();
      expect(breakItem?.breakType).toBe('COUNT_MISMATCH');
      expect(breakItem?.description).toContain('Extracted 3 from SAP but target contains 2');
      expect(dlqService.enqueue).toHaveBeenCalled();
    });

    it('Condition 2: should detect Checksum / Financial Balance Variance (ERR-RECON-002)', async () => {
      const srcRecords = [{ id: '1', netAmountUSD: 1000.0 }];
      const tgtRecords = [{ id: '1', netAmountUSD: 950.0 }]; // Variance $50

      const report = await engine.reconcileBatch({
        runId: 'RUN-1003',
        correlationId: 'CORR-1003',
        jobCode: 'SAP_GL_DAILY_SYNC',
        sourceRecords: srcRecords,
        targetRecords: tgtRecords,
        startTimeMs: 1000,
        endTimeMs: 2000
      });

      expect(report.status).toBe('UNRECONCILED');
      expect(report.dimensionResults.accuracy.status).toBe('FAILED');
      expect(report.metrics.controlSumDifferenceUSD).toBe(50.0);

      const breakItem = report.exceptions.find((e) => e.errorId === 'ERR-RECON-002');
      expect(breakItem).toBeDefined();
      expect(breakItem?.breakType).toBe('CHECKSUM_VARIANCE');
      expect(breakItem?.description).toContain('Checksum or balance variance detected');
    });

    it('Condition 3: should detect Referential Integrity Violations (ERR-RECON-003)', async () => {
      const records = [
        { id: 'DOC-1', glAccount: 'UNREGISTERED_GL_999', costCenter: 'CC_100', netAmountUSD: 100 }
      ];

      const report = await engine.reconcileBatch({
        runId: 'RUN-1004',
        correlationId: 'CORR-1004',
        jobCode: 'SAP_GL_DAILY_SYNC',
        sourceRecords: records,
        targetRecords: records,
        startTimeMs: 1000,
        endTimeMs: 2000,
        knownMasterDataKeys: {
          glAccounts: ['400000', '100000'],
          costCenters: ['CC_100']
        }
      });

      expect(report.status).toBe('UNRECONCILED');
      expect(report.dimensionResults.consistency.status).toBe('FAILED');

      const breakItem = report.exceptions.find((e) => e.errorId === 'ERR-RECON-003');
      expect(breakItem).toBeDefined();
      expect(breakItem?.breakType).toBe('REFERENTIAL_INTEGRITY');
      expect(breakItem?.description).toContain("GL Account 'UNREGISTERED_GL_999' does not exist");
    });
  });

  describe('Part 3 — Reports & Dashboards', () => {
    it('should generate valid Daily Reconciliation Dashboard metrics', () => {
      const dashboard = engine.generateDailyDashboard('2026-08-19');
      expect(dashboard.dashboardDate).toBe('2026-08-19');
      expect(dashboard.totalReconciliations).toBe(48);
      expect(dashboard.passedCount).toBe(47);
      expect(dashboard.passRatePercentage).toBeGreaterThan(95);
      expect(dashboard.agingBreakdown).toHaveProperty('under4Hours');
      expect(dashboard.dataQualityFailuresByRule.length).toBeGreaterThan(0);
    });

    it('should generate valid Monthly Audit Report with cryptographic audit hash', () => {
      const auditReport = engine.generateMonthlyAuditReport('2026-08');
      expect(auditReport.reportMonth).toBe('2026-08');
      expect(auditReport.totalBatchRuns).toBeGreaterThan(1000);
      expect(auditReport.resolutionRatePercentage).toBe(100.0);
      expect(auditReport.cryptographicAuditHash).toMatch(/^[a-f0-9]{64}$/);
      expect(auditReport.auditTrailSummary.length).toBeGreaterThan(0);
    });
  });

  describe('Part 5 — 25+ Data Quality Rules Registry', () => {
    it('should contain at least 25 concrete Data Quality rules in the registry', () => {
      expect(DATA_QUALITY_RULES_REGISTRY.length).toBeGreaterThanOrEqual(25);
      expect(DATA_QUALITY_RULES_REGISTRY.length).toBe(28);
    });

    it('should have all required fields populated on every DQ rule', () => {
      for (const rule of DATA_QUALITY_RULES_REGISTRY) {
        expect(rule.ruleId).toMatch(/^DQ-[A-Z]+-[0-9]{3}$/);
        expect(rule.domain).toBeTruthy();
        expect(rule.entity).toBeTruthy();
        expect(rule.fields.length).toBeGreaterThan(0);
        expect(rule.ruleDescription).toBeTruthy();
        expect(rule.category).toBeTruthy();
        expect(rule.validationLogic).toBeTruthy();
        expect(rule.severity).toMatch(/^P[1-4]$/);
        expect(rule.failureAction).toBeTruthy();
        expect(rule.errorMapping).toMatch(/^ERR-/);
        expect(rule.owner).toBeTruthy();
      }
    });

    it('should include explicit DQ rules for the 3 reconciliation conditions', () => {
      const countRule = DATA_QUALITY_RULES_REGISTRY.find((r) => r.ruleId === 'DQ-RECON-001');
      expect(countRule).toBeDefined();
      expect(countRule?.errorMapping).toBe('ERR-RECON-001');

      const checksumRule = DATA_QUALITY_RULES_REGISTRY.find((r) => r.ruleId === 'DQ-RECON-002');
      expect(checksumRule).toBeDefined();
      expect(checksumRule?.errorMapping).toBe('ERR-RECON-002');

      const refRule = DATA_QUALITY_RULES_REGISTRY.find((r) => r.ruleId === 'DQ-REF-001');
      expect(refRule).toBeDefined();
      expect(refRule?.errorMapping).toBe('ERR-RECON-003');
    });
  });
});
