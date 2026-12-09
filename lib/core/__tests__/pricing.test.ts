import { describe, expect, it } from "vitest";
import {
  computeQuote,
  DEFAULT_PRICING_CONFIG,
  validatePricingConfig,
  type PricingConfig,
} from "../pricing";

const GH = 100; // pesewas per cedi

describe("pricing", () => {
  it("matches the business plan's illustrative GH₵1,000 / 24-month example", () => {
    const quote = computeQuote({
      baseMonthlyRentMinor: 1_000 * GH,
      months: 24,
    });

    expect(quote.markupMonthlyMinor).toBe(50 * GH); // 5%
    expect(quote.tenantMonthlyRentMinor).toBe(1_050 * GH);
    expect(quote.tenantRentTotalMinor).toBe(25_200 * GH);
    expect(quote.advanceDueMinor).toBe(12_600 * GH); // 50% advance
    expect(quote.balanceDueMinor).toBe(12_600 * GH);
    expect(quote.tenantFeeMinor).toBe(50 * GH);
    expect(quote.upfrontDueMinor).toBe(12_650 * GH);
    expect(quote.tenantPayableTotalMinor).toBe(25_250 * GH);
    expect(quote.landlordPayoutMinor).toBe(23_950 * GH);
    expect(quote.platformRevenueMinor).toBe(1_300 * GH);
  });

  it("keeps the ledger conserved (payout + platform = tenant total)", () => {
    const quote = computeQuote({ baseMonthlyRentMinor: 87_500, months: 7 });
    expect(quote.landlordPayoutMinor + quote.platformRevenueMinor).toBe(
      quote.tenantPayableTotalMinor,
    );
  });

  it("does not double-deduct the 5% component", () => {
    const quote = computeQuote({ baseMonthlyRentMinor: 200_000, months: 12 });
    expect(quote.platformRevenueMinor).toBe(
      quote.markupTotalMinor + quote.tenantFeeMinor + quote.landlordFeeMinor,
    );
    expect(quote.markupTotalMinor).toBe(quote.markupMonthlyMinor * 12);
  });

  it("handles zero markup", () => {
    const config: PricingConfig = {
      ...DEFAULT_PRICING_CONFIG,
      markupBps: 0,
      tenantFeeMinor: 0,
      landlordFeeMinor: 0,
    };
    const quote = computeQuote({
      baseMonthlyRentMinor: 100_000,
      months: 1,
      config,
    });
    expect(quote.markupMonthlyMinor).toBe(0);
    expect(quote.tenantMonthlyRentMinor).toBe(100_000);
    expect(quote.platformRevenueMinor).toBe(0);
  });

  it("rounds monthly markup correctly", () => {
    const config: PricingConfig = {
      markupBps: 500,
      tenantFeeMinor: 0,
      landlordFeeMinor: 0,
      advanceBps: 5_000,
    };
    const quote = computeQuote({
      baseMonthlyRentMinor: 3_333,
      months: 1,
      config,
    });
    expect(quote.markupMonthlyMinor).toBe(167);
    expect(quote.tenantMonthlyRentMinor).toBe(3_500);
    expect(quote.advanceDueMinor).toBe(1_750);
  });

  it("supports a custom config", () => {
    const config: PricingConfig = {
      markupBps: 1_000,
      tenantFeeMinor: 1_000,
      landlordFeeMinor: 2_000,
      advanceBps: 0,
    };
    const quote = computeQuote({
      baseMonthlyRentMinor: 100_000,
      months: 2,
      config,
    });
    expect(quote.tenantMonthlyRentMinor).toBe(110_000);
    expect(quote.advanceDueMinor).toBe(0);
    expect(quote.balanceDueMinor).toBe(220_000);
    expect(quote.tenantPayableTotalMinor).toBe(221_000);
  });

  it("validates inputs", () => {
    expect(() => computeQuote({ baseMonthlyRentMinor: -1, months: 1 })).toThrow(
      RangeError,
    );
    expect(() => computeQuote({ baseMonthlyRentMinor: 1, months: 0 })).toThrow(
      RangeError,
    );
    expect(() =>
      computeQuote({ baseMonthlyRentMinor: 1, months: 1.5 }),
    ).toThrow(RangeError);
  });

  it("validates config bounds", () => {
    expect(() =>
      validatePricingConfig({ ...DEFAULT_PRICING_CONFIG, markupBps: 20_000 }),
    ).toThrow(RangeError);
  });
});
