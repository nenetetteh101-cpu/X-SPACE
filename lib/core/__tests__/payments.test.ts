import { describe, expect, it } from "vitest";
import { computeQuote } from "../pricing";
import {
  buildReceipt,
  buildSettlement,
  formatReceiptNumber,
  nextReceiptSequence,
  ProcessedEventStore,
  processPaymentEvent,
  type PaymentEvent,
} from "../payments";

function event(overrides: Partial<PaymentEvent> = {}): PaymentEvent {
  return {
    id: "evt-1",
    paymentId: "pay-1",
    type: "payment.succeeded",
    occurredAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("payment events", () => {
  it("applies a valid event", () => {
    const store = new ProcessedEventStore();
    const result = processPaymentEvent("pending", event(), store);
    expect(result).toMatchObject({
      duplicate: false,
      applied: true,
      previousState: "pending",
      state: "succeeded",
    });
    expect(store.has("evt-1")).toBe(true);
  });

  it("is idempotent: replaying the same event id is a no-op", () => {
    const store = new ProcessedEventStore();
    processPaymentEvent("pending", event(), store);
    const replay = processPaymentEvent("succeeded", event(), store);
    expect(replay).toMatchObject({ duplicate: true, applied: false, state: "succeeded" });
  });

  it("treats a new event id already in the target state as a no-op", () => {
    const store = new ProcessedEventStore();
    const result = processPaymentEvent("succeeded", event({ id: "evt-2" }), store);
    expect(result).toMatchObject({ duplicate: false, applied: false, state: "succeeded" });
  });

  it("rejects events that move the payment backwards", () => {
    const store = new ProcessedEventStore();
    expect(() =>
      processPaymentEvent("succeeded", event({ type: "payment.pending" }), store),
    ).toThrow(/illegal transition/);
  });
});

describe("settlement", () => {
  it("balances to the tenant payable total", () => {
    const quote = computeQuote({ baseMonthlyRentMinor: 100_000, months: 12 });
    const settlement = buildSettlement(quote);
    const sum = settlement.lines.reduce((s, l) => s + l.amountMinor, 0);
    expect(sum).toBe(quote.tenantPayableTotalMinor);
    expect(settlement.landlordPayoutMinor).toBe(quote.landlordPayoutMinor);
    expect(settlement.platformRevenueMinor).toBe(quote.platformRevenueMinor);
  });
});

describe("receipts", () => {
  it("formats and increments receipt numbers", () => {
    expect(formatReceiptNumber(2026, 1)).toBe("XP-RCP-2026-000001");
    expect(nextReceiptSequence()).toBe(1);
    expect(nextReceiptSequence("XP-RCP-2026-000001")).toBe(2);
    expect(() => nextReceiptSequence("bad")).toThrow();
    expect(() => formatReceiptNumber(2026, 0)).toThrow(RangeError);
  });

  it("builds a receipt with correct amounts and expiry date", () => {
    const quote = computeQuote({ baseMonthlyRentMinor: 100_000, months: 24 });
    const receipt = buildReceipt({
      receiptNumber: formatReceiptNumber(2026, 1),
      quote,
      landlordCode: "XPLD-2026-008521",
      landlordName: "Ama Mensah",
      tenantName: "Kofi Boateng",
      propertyLabel: "2-bedroom, Kejetia",
      method: "momo",
      moveInDate: "2026-01-31T00:00:00.000Z",
      issuedAt: "2026-01-10T00:00:00.000Z",
    });

    expect(receipt.landlordCode).toBe("XPLD-2026-008521");
    expect(receipt.months).toBe(24);
    expect(receipt.years).toBe(2);
    expect(receipt.expiryDate).toBe("2028-01-31T00:00:00.000Z");
    expect(receipt.amounts.totalPaidMinor).toBe(quote.tenantPayableTotalMinor);
    expect(receipt.amounts.advancePaidMinor).toBe(quote.advanceDueMinor);
    expect(receipt.amounts.balanceDueMinor).toBe(quote.balanceDueMinor);
  });
});
