import { addMonths } from "./dates";
import type { Minor } from "./money";
import type { Quote } from "./pricing";
import { paymentMachine, type PaymentState } from "./workflows";

export type PaymentMethod = "bank" | "momo";

export type PaymentEventType =
  | "payment.pending"
  | "payment.succeeded"
  | "payment.failed"
  | "escrow.held"
  | "escrow.released"
  | "refund.completed";

export interface PaymentEvent {
  /** Provider event id — used for idempotency. */
  id: string;
  paymentId: string;
  type: PaymentEventType;
  occurredAt: string;
}

const EVENT_TARGET: Record<PaymentEventType, PaymentState> = {
  "payment.pending": "pending",
  "payment.succeeded": "succeeded",
  "payment.failed": "failed",
  "escrow.held": "held",
  "escrow.released": "released",
  "refund.completed": "refunded",
};

/** Tracks processed provider event ids so replays never double-apply. */
export class ProcessedEventStore {
  private readonly seen = new Set<string>();

  has(id: string): boolean {
    return this.seen.has(id);
  }

  add(id: string): void {
    this.seen.add(id);
  }
}

export interface PaymentResult {
  duplicate: boolean;
  applied: boolean;
  previousState: PaymentState;
  state: PaymentState;
}

/**
 * Apply a provider event idempotently. Replaying the same event id is a no-op.
 * An event that would move the payment backwards/sideways is rejected.
 */
export function processPaymentEvent(
  currentState: PaymentState,
  event: PaymentEvent,
  store: ProcessedEventStore,
): PaymentResult {
  if (store.has(event.id)) {
    return {
      duplicate: true,
      applied: false,
      previousState: currentState,
      state: currentState,
    };
  }

  const target = EVENT_TARGET[event.type];

  // Already in the target state (e.g. duplicate delivery with a new id): no-op.
  if (currentState === target) {
    store.add(event.id);
    return {
      duplicate: false,
      applied: false,
      previousState: currentState,
      state: currentState,
    };
  }

  const next = paymentMachine.transition(currentState, target);
  store.add(event.id);
  return {
    duplicate: false,
    applied: true,
    previousState: currentState,
    state: next,
  };
}

/* -------------------------------------------------------------------------- */
/* Settlement                                                                 */
/* -------------------------------------------------------------------------- */
export interface SettlementLine {
  label: string;
  amountMinor: Minor;
}

export interface Settlement {
  tenantPayableMinor: Minor;
  landlordPayoutMinor: Minor;
  platformRevenueMinor: Minor;
  lines: SettlementLine[];
}

/** Split a quote into the ledger distribution; asserts money conservation. */
export function buildSettlement(quote: Quote): Settlement {
  const lines: SettlementLine[] = [
    { label: "Landlord payout", amountMinor: quote.landlordPayoutMinor },
    { label: "Platform markup", amountMinor: quote.markupTotalMinor },
    { label: "Landlord platform fee", amountMinor: quote.landlordFeeMinor },
    { label: "Tenant platform fee", amountMinor: quote.tenantFeeMinor },
  ];

  const total = lines.reduce((sum, line) => sum + line.amountMinor, 0);
  if (total !== quote.tenantPayableTotalMinor) {
    throw new Error(
      `settlement does not balance: ${total} !== ${quote.tenantPayableTotalMinor}`,
    );
  }

  return {
    tenantPayableMinor: quote.tenantPayableTotalMinor,
    landlordPayoutMinor: quote.landlordPayoutMinor,
    platformRevenueMinor: quote.platformRevenueMinor,
    lines,
  };
}

/* -------------------------------------------------------------------------- */
/* Receipts                                                                   */
/* -------------------------------------------------------------------------- */
const RECEIPT_RE = /^XP-RCP-(\d{4})-(\d{6})$/;

export function formatReceiptNumber(year: number, sequence: number): string {
  if (!Number.isInteger(year) || year < 2000 || year > 9999) {
    throw new RangeError("year must be a four-digit integer between 2000 and 9999");
  }
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > 999999) {
    throw new RangeError("sequence must be an integer between 1 and 999999");
  }
  return `XP-RCP-${year}-${String(sequence).padStart(6, "0")}`;
}

export function nextReceiptSequence(lastReceiptNumber?: string): number {
  if (!lastReceiptNumber) return 1;
  const match = RECEIPT_RE.exec(lastReceiptNumber);
  if (!match) {
    throw new Error(`invalid receipt number: ${lastReceiptNumber}`);
  }
  const next = Number(match[2]) + 1;
  if (next > 999999) {
    throw new Error("receipt sequence exhausted for this year");
  }
  return next;
}

export interface ReceiptInput {
  receiptNumber: string;
  quote: Quote;
  landlordCode: string;
  landlordName: string;
  tenantName: string;
  propertyLabel: string;
  method: PaymentMethod;
  moveInDate: string;
  issuedAt?: string;
}

export interface Receipt {
  receiptNumber: string;
  landlordCode: string;
  landlordName: string;
  tenantName: string;
  propertyLabel: string;
  method: PaymentMethod;
  months: number;
  years: number;
  moveInDate: string;
  expiryDate: string;
  issuedAt: string;
  amounts: {
    monthlyRentMinor: Minor;
    rentTotalMinor: Minor;
    tenantFeeMinor: Minor;
    totalPaidMinor: Minor;
    advancePaidMinor: Minor;
    balanceDueMinor: Minor;
    landlordPayoutMinor: Minor;
    platformRevenueMinor: Minor;
  };
}

/** Immutable, printable receipt snapshot (PDF-ready data). */
export function buildReceipt(input: ReceiptInput): Receipt {
  const { quote } = input;
  return {
    receiptNumber: input.receiptNumber,
    landlordCode: input.landlordCode,
    landlordName: input.landlordName,
    tenantName: input.tenantName,
    propertyLabel: input.propertyLabel,
    method: input.method,
    months: quote.months,
    years: quote.months / 12,
    moveInDate: input.moveInDate,
    expiryDate: addMonths(input.moveInDate, quote.months),
    issuedAt: input.issuedAt ?? new Date().toISOString(),
    amounts: {
      monthlyRentMinor: quote.tenantMonthlyRentMinor,
      rentTotalMinor: quote.tenantRentTotalMinor,
      tenantFeeMinor: quote.tenantFeeMinor,
      totalPaidMinor: quote.tenantPayableTotalMinor,
      advancePaidMinor: quote.advanceDueMinor,
      balanceDueMinor: quote.balanceDueMinor,
      landlordPayoutMinor: quote.landlordPayoutMinor,
      platformRevenueMinor: quote.platformRevenueMinor,
    },
  };
}
