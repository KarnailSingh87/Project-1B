import { ValidationError } from '@/shared/errors';

export interface ExchangeRateLookup {
  sourceCurrency: string;
  targetCurrency: string;
  rate: number;
  rateDate: string; // YYYY-MM-DD
  sourceProvider: 'SAP_TCURR' | 'ECB' | 'MARKET_BLOOMBERG';
}

export interface CurrencyConversionOptions {
  sourceCurrency: string;
  targetCurrency: string;
  amount: number;
  effectiveDate: string; // YYYY-MM-DD
  ratesTable?: ExchangeRateLookup[];
  baseTriangulationCurrency?: string; // Default 'USD' or 'EUR'
}

export interface CurrencyConversionResult {
  originalAmount: number;
  convertedAmount: number;
  sourceCurrency: string;
  targetCurrency: string;
  appliedRate: number;
  rateDate: string;
  rateSource: string;
  isTriangulated: boolean;
  triangulationBase?: string;
}

export class CurrencyConverterService {
  private readonly defaultRates: Map<string, ExchangeRateLookup> = new Map();

  constructor(initialRates: ExchangeRateLookup[] = []) {
    // Seed default common rates
    const seedRates: ExchangeRateLookup[] = [
      { sourceCurrency: 'EUR', targetCurrency: 'USD', rate: 1.085, rateDate: '2025-01-01', sourceProvider: 'SAP_TCURR' },
      { sourceCurrency: 'GBP', targetCurrency: 'USD', rate: 1.275, rateDate: '2025-01-01', sourceProvider: 'SAP_TCURR' },
      { sourceCurrency: 'JPY', targetCurrency: 'USD', rate: 0.0066, rateDate: '2025-01-01', sourceProvider: 'SAP_TCURR' },
      { sourceCurrency: 'CHF', targetCurrency: 'USD', rate: 1.12, rateDate: '2025-01-01', sourceProvider: 'SAP_TCURR' },
      { sourceCurrency: 'CAD', targetCurrency: 'USD', rate: 0.735, rateDate: '2025-01-01', sourceProvider: 'SAP_TCURR' },
      { sourceCurrency: 'AUD', targetCurrency: 'USD', rate: 0.655, rateDate: '2025-01-01', sourceProvider: 'SAP_TCURR' },
      ...initialRates
    ];

    for (const rate of seedRates) {
      this.defaultRates.set(`${rate.sourceCurrency}_${rate.targetCurrency}`, rate);
    }
  }

  /**
   * Performs ISO-standard currency conversion with triangulation and banker's rounding.
   */
  public convert(options: CurrencyConversionOptions): CurrencyConversionResult {
    const src = options.sourceCurrency.trim().toUpperCase();
    const tgt = options.targetCurrency.trim().toUpperCase();

    if (!src || src.length !== 3) {
      throw new ValidationError(`Invalid source currency code: '${options.sourceCurrency}'`);
    }
    if (!tgt || tgt.length !== 3) {
      throw new ValidationError(`Invalid target currency code: '${options.targetCurrency}'`);
    }

    // 1. Identity conversion
    if (src === tgt) {
      const rounded = this.applyBankersRounding(options.amount, this.getCurrencyDecimals(tgt));
      return {
        originalAmount: options.amount,
        convertedAmount: rounded,
        sourceCurrency: src,
        targetCurrency: tgt,
        appliedRate: 1.0,
        rateDate: options.effectiveDate,
        rateSource: 'IDENTITY',
        isTriangulated: false
      };
    }

    // 2. Direct Rate Lookup
    const directKey = `${src}_${tgt}`;
    const directRate = options.ratesTable?.find((r) => r.sourceCurrency === src && r.targetCurrency === tgt) ||
      this.defaultRates.get(directKey);

    if (directRate) {
      if (directRate.rate <= 0) {
        throw new ValidationError(`Invalid non-positive exchange rate encountered for pair ${directKey}: ${directRate.rate}`);
      }
      const rawConverted = options.amount * directRate.rate;
      const converted = this.applyBankersRounding(rawConverted, this.getCurrencyDecimals(tgt));

      return {
        originalAmount: options.amount,
        convertedAmount: converted,
        sourceCurrency: src,
        targetCurrency: tgt,
        appliedRate: directRate.rate,
        rateDate: directRate.rateDate,
        rateSource: directRate.sourceProvider,
        isTriangulated: false
      };
    }

    // 3. Inverse Rate Lookup
    const inverseKey = `${tgt}_${src}`;
    const inverseRate = options.ratesTable?.find((r) => r.sourceCurrency === tgt && r.targetCurrency === src) ||
      this.defaultRates.get(inverseKey);

    if (inverseRate && inverseRate.rate > 0) {
      const calculatedRate = 1.0 / inverseRate.rate;
      const rawConverted = options.amount * calculatedRate;
      const converted = this.applyBankersRounding(rawConverted, this.getCurrencyDecimals(tgt));

      return {
        originalAmount: options.amount,
        convertedAmount: converted,
        sourceCurrency: src,
        targetCurrency: tgt,
        appliedRate: Number(calculatedRate.toFixed(8)),
        rateDate: inverseRate.rateDate,
        rateSource: `${inverseRate.sourceProvider}_INVERTED`,
        isTriangulated: false
      };
    }

    // 4. Triangulation via base currency (Default: USD)
    const base = (options.baseTriangulationCurrency || 'USD').toUpperCase();
    if (src !== base && tgt !== base) {
      const srcToBase = this.findRate(src, base, options.ratesTable);
      const baseToTgt = this.findRate(base, tgt, options.ratesTable);

      if (srcToBase && baseToTgt) {
        const combinedRate = srcToBase * baseToTgt;
        const rawConverted = options.amount * combinedRate;
        const converted = this.applyBankersRounding(rawConverted, this.getCurrencyDecimals(tgt));

        return {
          originalAmount: options.amount,
          convertedAmount: converted,
          sourceCurrency: src,
          targetCurrency: tgt,
          appliedRate: Number(combinedRate.toFixed(8)),
          rateDate: options.effectiveDate,
          rateSource: 'TRIANGULATED',
          isTriangulated: true,
          triangulationBase: base
        };
      }
    }

    throw new ValidationError(
      `No valid exchange rate or triangulation path available for currency conversion pair ${src} -> ${tgt} on ${options.effectiveDate}`
    );
  }

  private findRate(src: string, tgt: string, customRates?: ExchangeRateLookup[]): number | null {
    const direct = customRates?.find((r) => r.sourceCurrency === src && r.targetCurrency === tgt) ||
      this.defaultRates.get(`${src}_${tgt}`);
    if (direct && direct.rate > 0) return direct.rate;

    const inverse = customRates?.find((r) => r.sourceCurrency === tgt && r.targetCurrency === src) ||
      this.defaultRates.get(`${tgt}_${src}`);
    if (inverse && inverse.rate > 0) return 1.0 / inverse.rate;

    return null;
  }

  /**
   * Applies Banker's Rounding (Round Half-to-Even)
   */
  public applyBankersRounding(value: number, decimals: number = 2): number {
    const factor = Math.pow(10, decimals);
    const n = +(decimals ? value * factor : value).toFixed(8);
    const i = Math.floor(n);
    const f = n - i;
    const e = 1e-8;
    const r = f > 0.5 - e && f < 0.5 + e ? (i % 2 === 0 ? i : i + 1) : Math.round(n);
    return decimals ? r / factor : r;
  }

  /**
   * Returns standard minor unit decimal places for ISO 4217 currency.
   */
  public getCurrencyDecimals(currency: string): number {
    switch (currency) {
      case 'JPY':
      case 'KRW':
      case 'CLP':
      case 'VND':
        return 0;
      case 'BHD':
      case 'KWD':
      case 'OMR':
      case 'TND':
        return 3;
      default:
        return 2;
    }
  }
}

export const currencyConverter = new CurrencyConverterService();
