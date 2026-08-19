import { describe, it, expect } from 'vitest';
import {
  DASHBOARD_PANELS_REGISTRY,
  ALERT_RULES_REGISTRY,
  validateStructuredLog,
  StructuredLogSchema
} from '@/modules/integration';

describe('D6 Monitoring & Alerting Dashboard Specification', () => {
  describe('Part 1 — Exactly 12 Primary Monitoring Panels', () => {
    it('should contain exactly 12 primary dashboard panels in registry', () => {
      expect(DASHBOARD_PANELS_REGISTRY.length).toBe(12);
    });

    it('should contain unique panel IDs from PANEL-01 to PANEL-12', () => {
      const panelIds = DASHBOARD_PANELS_REGISTRY.map((p) => p.panelId);
      const uniqueIds = new Set(panelIds);
      expect(uniqueIds.size).toBe(12);
      for (let i = 1; i <= 12; i++) {
        const expectedId = `PANEL-${String(i).padStart(2, '0')}`;
        expect(panelIds).toContain(expectedId);
      }
    });

    it('should cover all 12 required operational topics', () => {
      const panelNames = DASHBOARD_PANELS_REGISTRY.map((p) => p.panelName.toLowerCase());
      expect(panelNames.some((n) => n.includes('pipeline health'))).toBe(true);
      expect(panelNames.some((n) => n.includes('processing throughput'))).toBe(true);
      expect(panelNames.some((n) => n.includes('processing latency'))).toBe(true);
      expect(panelNames.some((n) => n.includes('success / failure rate'))).toBe(true);
      expect(panelNames.some((n) => n.includes('error distribution'))).toBe(true);
      expect(panelNames.some((n) => n.includes('retry activity'))).toBe(true);
      expect(panelNames.some((n) => n.includes('circuit breaker state'))).toBe(true);
      expect(panelNames.some((n) => n.includes('dlq volume'))).toBe(true);
      expect(panelNames.some((n) => n.includes('reconciliation status'))).toBe(true);
      expect(panelNames.some((n) => n.includes('data-quality failures'))).toBe(true);
      expect(panelNames.some((n) => n.includes('infrastructure health'))).toBe(true);
      expect(panelNames.some((n) => n.includes('sla / slo compliance'))).toBe(true);
    });

    it('should have all 11 required attributes defined on every panel', () => {
      for (const panel of DASHBOARD_PANELS_REGISTRY) {
        expect(panel.panelId).toBeTruthy();
        expect(panel.panelName).toBeTruthy();
        expect(panel.purpose).toBeTruthy();
        expect(panel.dataSource).toBeTruthy();
        expect(panel.metrics).toBeTruthy();
        expect(panel.queryAggregation).toBeTruthy();
        expect(panel.refreshInterval).toBeTruthy();
        expect(panel.warningThreshold).toBeTruthy();
        expect(panel.criticalThreshold).toBeTruthy();
        expect(panel.visualization).toBeTruthy();
        expect(panel.drillDown).toBeTruthy();
      }
    });
  });

  describe('Part 2 — Structured JSON Logging Standard', () => {
    it('should successfully validate a valid production JSON log with correlation_id', () => {
      const sampleLog = {
        correlation_id: '87b2b80a-9d93-4a6c-9476-dcf02fa5bc4e',
        timestamp: '2026-08-19T14:30:15.124Z',
        level: 'info',
        service_name: 'sap-financial-analytics-gateway',
        environment: 'production',
        component: 'RECONCILIATION_ENGINE',
        action: 'RECONCILE_EVAL',
        job_id: 'exec_990142_b1',
        business_key: 'DOC-1000000420',
        duration_ms: 154.2,
        status: 'SUCCESS',
        error_details: null,
        http_context: null,
        actor: 'BATCH_SCHEDULER'
      };

      const validated = validateStructuredLog(sampleLog);
      expect(validated.correlation_id).toBe('87b2b80a-9d93-4a6c-9476-dcf02fa5bc4e');
      expect(validated.duration_ms).toBe(154.2);
    });

    it('should reject logs missing mandatory correlation_id or with invalid UUID', () => {
      const invalidLogMissingCorr = {
        timestamp: '2026-08-19T14:30:15.124Z',
        level: 'info',
        service_name: 'sap-financial-analytics-gateway',
        environment: 'production',
        component: 'SAP_ADAPTER',
        action: 'EXTRACT_ODATA',
        job_id: 'exec_1',
        business_key: 'DOC-1',
        duration_ms: 10,
        status: 'SUCCESS',
        error_details: null,
        http_context: null,
        actor: 'SYSTEM'
      };

      expect(() => validateStructuredLog(invalidLogMissingCorr)).toThrow();

      const invalidLogMalformedUuid = {
        ...invalidLogMissingCorr,
        correlation_id: 'not-a-valid-uuid'
      };

      expect(() => validateStructuredLog(invalidLogMalformedUuid)).toThrow();
    });
  });

  describe('Part 3 — 15+ Concrete Alert Rules', () => {
    it('should contain at least 15 alert rules in registry', () => {
      expect(ALERT_RULES_REGISTRY.length).toBeGreaterThanOrEqual(15);
      expect(ALERT_RULES_REGISTRY.length).toBe(16);
    });

    it('should have Kafka broker unreachable configured as Severity P1', () => {
      const kafkaAlert = ALERT_RULES_REGISTRY.find((a) => a.alertId === 'ALERT-01');
      expect(kafkaAlert).toBeDefined();
      expect(kafkaAlert?.name).toContain('Kafka broker unreachable');
      expect(kafkaAlert?.severity).toBe('P1');
      expect(kafkaAlert?.sla).toBe('15 Mins');
      expect(kafkaAlert?.notificationChannel).toContain('PagerDuty');
      expect(kafkaAlert?.automatedAction).toContain('Trip circuit breaker');
    });

    it('should have Disk space below 10% configured with automated log cleanup', () => {
      const diskAlert = ALERT_RULES_REGISTRY.find((a) => a.alertId === 'ALERT-02');
      expect(diskAlert).toBeDefined();
      expect(diskAlert?.name).toContain('Disk space below 10%');
      expect(diskAlert?.automatedAction).toContain('log truncation');
    });

    it('should include all required 15 alert conditions', () => {
      const names = ALERT_RULES_REGISTRY.map((a) => a.name.toLowerCase());
      expect(names.some((n) => n.includes('kafka broker unreachable'))).toBe(true);
      expect(names.some((n) => n.includes('disk space below 10%'))).toBe(true);
      expect(names.some((n) => n.includes('high error rate'))).toBe(true);
      expect(names.some((n) => n.includes('excessive retries'))).toBe(true);
      expect(names.some((n) => n.includes('circuit breaker open'))).toBe(true);
      expect(names.some((n) => n.includes('dlq growth'))).toBe(true);
      expect(names.some((n) => n.includes('reconciliation failure'))).toBe(true);
      expect(names.some((n) => n.includes('record count mismatch'))).toBe(true);
      expect(names.some((n) => n.includes('checksum variance'))).toBe(true);
      expect(names.some((n) => n.includes('referential integrity failure'))).toBe(true);
      expect(names.some((n) => n.includes('pipeline sla breach'))).toBe(true);
      expect(names.some((n) => n.includes('processing latency breach'))).toBe(true);
      expect(names.some((n) => n.includes('data-quality failure spike'))).toBe(true);
      expect(names.some((n) => n.includes('service availability degradation'))).toBe(true);
      expect(names.some((n) => n.includes('infrastructure resource exhaustion'))).toBe(true);
    });

    it('should have all 11 required fields populated on every alert rule', () => {
      for (const alert of ALERT_RULES_REGISTRY) {
        expect(alert.alertId).toMatch(/^ALERT-[0-9]{2}$/);
        expect(alert.name).toBeTruthy();
        expect(alert.triggerCondition).toBeTruthy();
        expect(alert.metric).toBeTruthy();
        expect(alert.threshold).toBeTruthy();
        expect(alert.severity).toMatch(/^P[1-4]$/);
        expect(alert.notificationChannel).toBeTruthy();
        expect(alert.recipient).toBeTruthy();
        expect(alert.sla).toBeTruthy();
        expect(alert.automatedAction).toBeTruthy();
        expect(alert.recoveryCondition).toBeTruthy();
      }
    });
  });
});
