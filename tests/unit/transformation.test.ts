import { describe, it, expect } from 'vitest';
import {
  FIELD_MAPPINGS_REGISTRY,
  currencyConverter,
  hierarchyFlattener,
  fiscalCalendarMapper,
  HierarchyRawNode
} from '@/modules/transformation';

describe('D3 Data Transformation Specification & Registry', () => {
  it('should contain 50+ total field mappings in registry', () => {
    expect(FIELD_MAPPINGS_REGISTRY.length).toBeGreaterThanOrEqual(50);
    expect(FIELD_MAPPINGS_REGISTRY.length).toBe(58);
  });

  it('should contain unique mapping IDs without any duplicates', () => {
    const ids = FIELD_MAPPINGS_REGISTRY.map((m) => m.mappingId);
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(ids.length);
  });

  it('should have all 16 required attributes populated on every single mapping', () => {
    for (const mapping of FIELD_MAPPINGS_REGISTRY) {
      expect(mapping.mappingId).toBeTruthy();
      expect(mapping.domain).toBeTruthy();
      expect(mapping.sourceSystem).toBeTruthy();
      expect(mapping.sourceEntity).toBeTruthy();
      expect(mapping.sourceField).toBeTruthy();
      expect(mapping.targetSystem).toBeTruthy();
      expect(mapping.targetEntity).toBeTruthy();
      expect(mapping.targetField).toBeTruthy();
      expect(mapping.sourceDatatype).toBeTruthy();
      expect(mapping.targetDatatype).toBeTruthy();
      expect(mapping.transformationLogic).toBeTruthy();
      expect(mapping.validationRule).toBeTruthy();
      expect(mapping.defaultNullHandling).toBeTruthy();
      expect(mapping.exampleInput).toBeDefined();
      expect(mapping.exampleOutput !== undefined).toBe(true);
      expect(mapping.errorBehaviour).toBeTruthy();
    }
  });

  describe('Sales Orders Domain Mappings (SD-SO)', () => {
    it('should include 3+ Sales Orders field mappings', () => {
      const soMappings = FIELD_MAPPINGS_REGISTRY.filter((m) => m.domain === 'SALES_ORDERS');
      expect(soMappings.length).toBeGreaterThanOrEqual(3);
      expect(soMappings.length).toBe(8);
    });

    it('should include Revenue Recognition Stage mapping (MAP-SO-008)', () => {
      const revRecMapping = FIELD_MAPPINGS_REGISTRY.find((m) => m.mappingId === 'MAP-SO-008');
      expect(revRecMapping).toBeDefined();
      expect(revRecMapping?.targetField).toBe('revenue_recognition_stage');
      expect(revRecMapping?.transformationLogic).toContain('REVENUE_RECOGNIZED');
      expect(revRecMapping?.exampleOutput).toBe('REVENUE_RECOGNIZED');
    });
  });

  describe('Fixed Assets Domain Mappings (FI-AA)', () => {
    it('should include 3+ Fixed Assets field mappings', () => {
      const faMappings = FIELD_MAPPINGS_REGISTRY.filter((m) => m.domain === 'FIXED_ASSETS');
      expect(faMappings.length).toBeGreaterThanOrEqual(3);
      expect(faMappings.length).toBe(8);
    });

    it('should include Depreciation Method mapping (MAP-FA-008)', () => {
      const depMapping = FIELD_MAPPINGS_REGISTRY.find((m) => m.mappingId === 'MAP-FA-008');
      expect(depMapping).toBeDefined();
      expect(depMapping?.targetField).toBe('depreciation_method');
      expect(depMapping?.transformationLogic).toContain('STRAIGHT_LINE');
      expect(depMapping?.exampleOutput).toBe('STRAIGHT_LINE');
    });
  });

  describe('Bank Statements Domain Mappings (FI-BL)', () => {
    it('should include 3+ Bank Statements field mappings', () => {
      const bsMappings = FIELD_MAPPINGS_REGISTRY.filter((m) => m.domain === 'BANK_STATEMENTS');
      expect(bsMappings.length).toBeGreaterThanOrEqual(3);
      expect(bsMappings.length).toBe(8);
    });

    it('should include Statement Format Normalization mapping (MAP-BS-008)', () => {
      const formatMapping = FIELD_MAPPINGS_REGISTRY.find((m) => m.mappingId === 'MAP-BS-008');
      expect(formatMapping).toBeDefined();
      expect(formatMapping?.targetField).toBe('statement_format_type');
      expect(formatMapping?.transformationLogic).toContain('SWIFT_MT940');
      expect(formatMapping?.exampleOutput).toBe('SWIFT_MT940');
    });
  });
});

describe('Advanced Transformation Pattern Engines', () => {
  describe('Currency Converter Service', () => {
    it('should handle identity conversion (USD -> USD) without rate lookup', () => {
      const result = currencyConverter.convert({
        sourceCurrency: 'USD',
        targetCurrency: 'USD',
        amount: 1000,
        effectiveDate: '2025-01-01'
      });
      expect(result.convertedAmount).toBe(1000);
      expect(result.appliedRate).toBe(1.0);
      expect(result.rateSource).toBe('IDENTITY');
    });

    it('should apply direct exchange rate (EUR -> USD)', () => {
      const result = currencyConverter.convert({
        sourceCurrency: 'EUR',
        targetCurrency: 'USD',
        amount: 100,
        effectiveDate: '2025-01-01'
      });
      expect(result.appliedRate).toBe(1.085);
      expect(result.convertedAmount).toBe(108.5);
    });

    it('should calculate inverted exchange rate (USD -> EUR)', () => {
      const result = currencyConverter.convert({
        sourceCurrency: 'USD',
        targetCurrency: 'EUR',
        amount: 108.5,
        effectiveDate: '2025-01-01'
      });
      expect(result.rateSource).toContain('INVERTED');
      expect(result.convertedAmount).toBe(100);
    });

    it('should triangulate conversion via base currency (GBP -> EUR via USD)', () => {
      const result = currencyConverter.convert({
        sourceCurrency: 'GBP',
        targetCurrency: 'EUR',
        amount: 100,
        effectiveDate: '2025-01-01'
      });
      expect(result.isTriangulated).toBe(true);
      expect(result.triangulationBase).toBe('USD');
      expect(result.convertedAmount).toBeGreaterThan(0);
    });

    it('should apply Banker Rounding correctly', () => {
      expect(currencyConverter.applyBankersRounding(2.5, 0)).toBe(2); // Round to even
      expect(currencyConverter.applyBankersRounding(3.5, 0)).toBe(4); // Round to even
      expect(currencyConverter.applyBankersRounding(12.345, 2)).toBe(12.34); // Even
      expect(currencyConverter.applyBankersRounding(12.355, 2)).toBe(12.36); // Even
    });

    it('should throw error for unknown unresolvable currency pair', () => {
      expect(() =>
        currencyConverter.convert({
          sourceCurrency: 'XYZ',
          targetCurrency: 'ABC',
          amount: 50,
          effectiveDate: '2025-01-01'
        })
      ).toThrow();
    });
  });

  describe('Hierarchy Flattener Service', () => {
    const rawNodes: HierarchyRawNode[] = [
      { nodeId: 'CORP_ROOT', nodeName: 'Global Corporation', parentId: null },
      { nodeId: 'EMEA', nodeName: 'EMEA Region', parentId: 'CORP_ROOT' },
      { nodeId: 'DE', nodeName: 'Germany Entity', parentId: 'EMEA' },
      { nodeId: 'CC_DE_01', nodeName: 'Berlin Cost Center', parentId: 'DE' },
      { nodeId: 'AMER', nodeName: 'Americas Region', parentId: 'CORP_ROOT' },
      { nodeId: 'US', nodeName: 'US Entity', parentId: 'AMER' },
      { nodeId: 'ORPHAN_01', nodeName: 'Unlinked Department', parentId: 'NON_EXISTENT_PARENT' }
    ];

    it('should flatten tree with correct level generation and materialized path', () => {
      const flattened = hierarchyFlattener.flattenHierarchy(rawNodes);
      expect(flattened.length).toBe(7);

      const root = flattened.find((n) => n.nodeId === 'CORP_ROOT');
      expect(root?.level).toBe(1);
      expect(root?.isRoot).toBe(true);
      expect(root?.pathString).toBe('/Global Corporation');

      const cc = flattened.find((n) => n.nodeId === 'CC_DE_01');
      expect(cc?.level).toBe(4);
      expect(cc?.isLeaf).toBe(true);
      expect(cc?.pathString).toBe('/Global Corporation/EMEA Region/Germany Entity/Berlin Cost Center');
      expect(cc?.level1Id).toBe('CORP_ROOT');
      expect(cc?.level2Id).toBe('EMEA');
      expect(cc?.level3Id).toBe('DE');
      expect(cc?.level4Id).toBe('CC_DE_01');
    });

    it('should re-parent orphan nodes to _UNASSIGNED_ virtual container', () => {
      const flattened = hierarchyFlattener.flattenHierarchy(rawNodes);
      const orphan = flattened.find((n) => n.nodeId === 'ORPHAN_01');
      expect(orphan).toBeDefined();
      expect(orphan?.parentId).toBe('_UNASSIGNED_');
      expect(orphan?.hasMissingParent).toBe(true);
      expect(orphan?.level).toBe(2);
    });

    it('should detect and safely break circular references', () => {
      const circularNodes: HierarchyRawNode[] = [
        { nodeId: 'N1', nodeName: 'Node 1', parentId: null },
        { nodeId: 'N2', nodeName: 'Node 2', parentId: 'N1' },
        { nodeId: 'N3', nodeName: 'Node 3', parentId: 'N2' },
        { nodeId: 'N1', nodeName: 'Node 1 Loop', parentId: 'N3' } // Creates loop
      ];

      const flattened = hierarchyFlattener.flattenHierarchy(circularNodes);
      expect(flattened.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('Fiscal-to-Calendar Period Mapper Service', () => {
    it('should map standard Calendar Year Variant K4', () => {
      const result = fiscalCalendarMapper.mapFiscalToCalendar({
        fiscalYear: 2025,
        fiscalPeriod: 4,
        variant: 'K4'
      });
      expect(result.calendarYear).toBe(2025);
      expect(result.calendarMonth).toBe(4);
      expect(result.calendarMonthFormatted).toBe('2025-04');
      expect(result.calendarQuarter).toBe('Q2');
      expect(result.periodStartDate).toBe('2025-04-01');
      expect(result.periodEndDate).toBe('2025-04-30');
      expect(result.isSpecialPeriod).toBe(false);
    });

    it('should correctly shift calendar year for April-March Variant V3', () => {
      // Period 1 = April 2025
      const period1 = fiscalCalendarMapper.mapFiscalToCalendar({
        fiscalYear: 2025,
        fiscalPeriod: 1,
        variant: 'V3'
      });
      expect(period1.calendarYear).toBe(2025);
      expect(period1.calendarMonth).toBe(4);
      expect(period1.calendarQuarter).toBe('Q2');

      // Period 10 = January 2026 (+1 year)
      const period10 = fiscalCalendarMapper.mapFiscalToCalendar({
        fiscalYear: 2025,
        fiscalPeriod: 10,
        variant: 'V3'
      });
      expect(period10.calendarYear).toBe(2026);
      expect(period10.calendarMonth).toBe(1);
      expect(period10.calendarQuarter).toBe('Q1');
      expect(period10.calendarMonthFormatted).toBe('2026-01');
    });

    it('should map special audit periods 13-16 to year-end adjustment', () => {
      const specialPeriod = fiscalCalendarMapper.mapFiscalToCalendar({
        fiscalYear: 2025,
        fiscalPeriod: '013',
        variant: 'K4'
      });
      expect(specialPeriod.isSpecialPeriod).toBe(true);
      expect(specialPeriod.fiscalPeriodFormatted).toBe('013');
      expect(specialPeriod.calendarMonth).toBe(12);
      expect(specialPeriod.calendarQuarter).toBe('Q4');
    });

    it('should handle leap years correctly for February end date', () => {
      const leapYear = fiscalCalendarMapper.mapFiscalToCalendar({
        fiscalYear: 2024,
        fiscalPeriod: 2,
        variant: 'K4'
      });
      expect(leapYear.isLeapYear).toBe(true);
      expect(leapYear.periodEndDate).toBe('2024-02-29');

      const nonLeapYear = fiscalCalendarMapper.mapFiscalToCalendar({
        fiscalYear: 2025,
        fiscalPeriod: 2,
        variant: 'K4'
      });
      expect(nonLeapYear.isLeapYear).toBe(false);
      expect(nonLeapYear.periodEndDate).toBe('2025-02-28');
    });

    it('should throw ValidationError for invalid fiscal period', () => {
      expect(() =>
        fiscalCalendarMapper.mapFiscalToCalendar({
          fiscalYear: 2025,
          fiscalPeriod: 18,
          variant: 'K4'
        })
      ).toThrow();
    });
  });
});
