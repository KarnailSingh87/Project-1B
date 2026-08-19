import { ValidationError } from '@/shared/errors';

export type FiscalYearVariant = 'K4' | 'V3' | 'V6' | 'V9';

export interface FiscalToCalendarInput {
  fiscalYear: number;
  fiscalPeriod: number | string;
  variant?: FiscalYearVariant; // Default 'K4' (Calendar Year)
}

export interface FiscalToCalendarResult {
  fiscalYear: number;
  fiscalPeriod: number;
  fiscalPeriodFormatted: string; // e.g. "003"
  variant: FiscalYearVariant;
  calendarYear: number;
  calendarMonth: number; // 1-12
  calendarMonthFormatted: string; // "YYYY-MM"
  calendarQuarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  periodStartDate: string; // YYYY-MM-DD
  periodEndDate: string; // YYYY-MM-DD
  isSpecialPeriod: boolean;
  isLeapYear: boolean;
}

export class FiscalCalendarMapperService {
  /**
   * Translates SAP Fiscal Period and Variant to normalized Gregorian Calendar coordinates.
   */
  public mapFiscalToCalendar(input: FiscalToCalendarInput): FiscalToCalendarResult {
    const variant = input.variant || 'K4';
    const rawPeriod = typeof input.fiscalPeriod === 'string'
      ? parseInt(input.fiscalPeriod, 10)
      : input.fiscalPeriod;

    if (isNaN(rawPeriod) || rawPeriod < 1 || rawPeriod > 16) {
      throw new ValidationError(
        `Invalid SAP fiscal period: '${input.fiscalPeriod}'. Must be numeric between 1 and 16.`
      );
    }

    if (input.fiscalYear < 1900 || input.fiscalYear > 2100) {
      throw new ValidationError(`Invalid fiscal year: '${input.fiscalYear}'.`);
    }

    const isSpecialPeriod = rawPeriod > 12;
    // For calculation of calendar month, map special periods (13-16) to the 12th period
    const effectivePeriod = isSpecialPeriod ? 12 : rawPeriod;

    let calendarYear = input.fiscalYear;
    let calendarMonth: number;

    switch (variant) {
      case 'K4': // Standard Calendar Year (Period 1 = Jan)
        calendarMonth = effectivePeriod;
        calendarYear = input.fiscalYear;
        break;

      case 'V3': // April 1 to March 31 (Period 1 = April)
        if (effectivePeriod <= 9) {
          calendarMonth = effectivePeriod + 3; // 1 -> 4 (Apr), 9 -> 12 (Dec)
          calendarYear = input.fiscalYear;
        } else {
          calendarMonth = effectivePeriod - 9; // 10 -> 1 (Jan), 12 -> 3 (Mar)
          calendarYear = input.fiscalYear + 1;
        }
        break;

      case 'V6': // July 1 to June 30 (Period 1 = July)
        if (effectivePeriod <= 6) {
          calendarMonth = effectivePeriod + 6; // 1 -> 7 (Jul), 6 -> 12 (Dec)
          calendarYear = input.fiscalYear;
        } else {
          calendarMonth = effectivePeriod - 6; // 7 -> 1 (Jan), 12 -> 6 (Jun)
          calendarYear = input.fiscalYear + 1;
        }
        break;

      case 'V9': // October 1 to September 30 (Period 1 = October)
        if (effectivePeriod <= 3) {
          calendarMonth = effectivePeriod + 9; // 1 -> 10 (Oct), 3 -> 12 (Dec)
          calendarYear = input.fiscalYear;
        } else {
          calendarMonth = effectivePeriod - 3; // 4 -> 1 (Jan), 12 -> 9 (Sep)
          calendarYear = input.fiscalYear + 1;
        }
        break;

      default:
        throw new ValidationError(`Unsupported SAP fiscal year variant: '${variant}'`);
    }

    const quarter = this.calculateCalendarQuarter(calendarMonth);
    const isLeap = this.isLeapYear(calendarYear);
    const lastDayOfMonth = this.getDaysInMonth(calendarYear, calendarMonth, isLeap);

    const monthStr = String(calendarMonth).padStart(2, '0');
    const periodStartDate = `${calendarYear}-${monthStr}-01`;
    const periodEndDate = `${calendarYear}-${monthStr}-${String(lastDayOfMonth).padStart(2, '0')}`;

    return {
      fiscalYear: input.fiscalYear,
      fiscalPeriod: rawPeriod,
      fiscalPeriodFormatted: String(rawPeriod).padStart(3, '0'),
      variant,
      calendarYear,
      calendarMonth,
      calendarMonthFormatted: `${calendarYear}-${monthStr}`,
      calendarQuarter: quarter,
      periodStartDate,
      periodEndDate,
      isSpecialPeriod,
      isLeapYear: isLeap
    };
  }

  public calculateCalendarQuarter(calendarMonth: number): 'Q1' | 'Q2' | 'Q3' | 'Q4' {
    if (calendarMonth >= 1 && calendarMonth <= 3) return 'Q1';
    if (calendarMonth >= 4 && calendarMonth <= 6) return 'Q2';
    if (calendarMonth >= 7 && calendarMonth <= 9) return 'Q3';
    return 'Q4';
  }

  public isLeapYear(year: number): boolean {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  }

  public getDaysInMonth(year: number, month: number, isLeap: boolean): number {
    switch (month) {
      case 2:
        return isLeap ? 29 : 28;
      case 4:
      case 6:
      case 9:
      case 11:
        return 30;
      default:
        return 31;
    }
  }
}

export const fiscalCalendarMapper = new FiscalCalendarMapperService();
