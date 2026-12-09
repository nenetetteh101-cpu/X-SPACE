import {
  applyBps,
  assertBps,
  assertNonNegativeInteger,
  type Minor,
} from "./money";

/** Tunable commercial terms. Kept as config so they can change without code edits. */
export interface PricingConfig {
  /** 5% markup on the landlord's stated rent (seen on the tenant side). */
  markupBps: number;
  /** Flat tenant platform fee, in pesewas. */
  tenantFeeMinor: Minor;
  /** Flat landlord platform fee, in pesewas. */
  landlordFeeMinor: Minor;
  /** Share of the tenant-facing rent total due as advance (50% = 5000 bps). */
  advanceBps: number;
}

export const DEFAULT_PRICING_CONFIG: PricingConfig = Object.freeze({
  markupBps: 500,
  tenantFeeMinor: 5_000,
  landlordFeeMinor: 5_000,
  advanceBps: 5_000,
});

export interface QuoteInput {
  baseMonthlyRentMinor: Minor;
  months: number;
  config?: PricingConfig;
}

export interface Quote {
  config: PricingConfig;
  months: number;
  /** Landlord's stated monthly rent. */
  baseMonthlyRentMinor: Minor;
  /** The 5% component for one month. */
  markupMonthlyMinor: Minor;
  /** What the tenant sees per month (base + markup). */
  tenantMonthlyRentMinor: Minor;
  /** Base rent across the whole tenancy. */
  baseRentTotalMinor: Minor;
  /** Markup across the whole tenancy. */
  markupTotalMinor: Minor;
  /** Tenant-facing rent across the whole tenancy. */
  tenantRentTotalMinor: Minor;
  tenantFeeMinor: Minor;
  landlordFeeMinor: Minor;
  /** Everything the tenant owes across the tenancy (rent + tenant fee). */
  tenantPayableTotalMinor: Minor;
  /** Rent portion due upfront (advance). */
  advanceDueMinor: Minor;
  /** Rent portion due after the advance. */
  balanceDueMinor: Minor;
  /** Upfront amount = advance + tenant fee. */
  upfrontDueMinor: Minor;
  /** What the landlord receives (base rent minus landlord fee). */
  landlordPayoutMinor: Minor;
  /** Platform revenue = markup + both flat fees. */
  platformRevenueMinor: Minor;
}

export function validatePricingConfig(config: PricingConfig): void {
  assertBps(config.markupBps, "markupBps");
  assertBps(config.advanceBps, "advanceBps");
  assertNonNegativeInteger(config.tenantFeeMinor, "tenantFeeMinor");
  assertNonNegativeInteger(config.landlordFeeMinor, "landlordFeeMinor");
}

export function assertMonths(months: number): void {
  if (!Number.isInteger(months) || months <= 0) {
    throw new RangeError("months must be a positive integer");
  }
}

/**
 * Single source of truth for all amounts in a rental transaction.
 * Guarantees: landlordPayout + platformRevenue === tenantPayableTotal.
 */
export function computeQuote(input: QuoteInput): Quote {
  const config = input.config ?? DEFAULT_PRICING_CONFIG;
  validatePricingConfig(config);
  assertNonNegativeInteger(input.baseMonthlyRentMinor, "baseMonthlyRentMinor");
  assertMonths(input.months);

  const baseMonthlyRentMinor = input.baseMonthlyRentMinor;
  const months = input.months;

  const markupMonthlyMinor = applyBps(baseMonthlyRentMinor, config.markupBps);
  const tenantMonthlyRentMinor = baseMonthlyRentMinor + markupMonthlyMinor;

  const baseRentTotalMinor = baseMonthlyRentMinor * months;
  const markupTotalMinor = markupMonthlyMinor * months;
  const tenantRentTotalMinor = tenantMonthlyRentMinor * months;

  const tenantPayableTotalMinor = tenantRentTotalMinor + config.tenantFeeMinor;
  const advanceDueMinor = applyBps(tenantRentTotalMinor, config.advanceBps);
  const balanceDueMinor = tenantRentTotalMinor - advanceDueMinor;
  const upfrontDueMinor = advanceDueMinor + config.tenantFeeMinor;

  const landlordPayoutMinor = baseRentTotalMinor - config.landlordFeeMinor;
  const platformRevenueMinor =
    markupTotalMinor + config.tenantFeeMinor + config.landlordFeeMinor;

  if (landlordPayoutMinor < 0) {
    throw new RangeError("landlord fee exceeds base rent total");
  }

  const conservation = landlordPayoutMinor + platformRevenueMinor;
  if (conservation !== tenantPayableTotalMinor) {
    // Guards against future arithmetic changes breaking the ledger invariant.
    throw new Error(
      `money conservation violated: ${conservation} !== ${tenantPayableTotalMinor}`,
    );
  }

  return {
    config,
    months,
    baseMonthlyRentMinor,
    markupMonthlyMinor,
    tenantMonthlyRentMinor,
    baseRentTotalMinor,
    markupTotalMinor,
    tenantRentTotalMinor,
    tenantFeeMinor: config.tenantFeeMinor,
    landlordFeeMinor: config.landlordFeeMinor,
    tenantPayableTotalMinor,
    advanceDueMinor,
    balanceDueMinor,
    upfrontDueMinor,
    landlordPayoutMinor,
    platformRevenueMinor,
  };
}
