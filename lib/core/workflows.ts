import { createMachine } from "./state-machine";

/* -------------------------------------------------------------------------- */
/* Verification                                                               */
/* -------------------------------------------------------------------------- */
export type VerificationState =
  | "unverified"
  | "pending"
  | "verified"
  | "rejected"
  | "suspended";

export const verificationMachine = createMachine<VerificationState>({
  unverified: ["pending"],
  pending: ["verified", "rejected"],
  rejected: ["pending"],
  verified: ["suspended"],
  suspended: ["verified"],
});

/* -------------------------------------------------------------------------- */
/* Room / listing                                                             */
/* -------------------------------------------------------------------------- */
export type RoomState =
  | "draft"
  | "available"
  | "on_request"
  | "reserved"
  | "booked"
  | "occupied"
  | "unavailable";

export const roomMachine = createMachine<RoomState>({
  draft: ["available"],
  available: ["on_request", "unavailable"],
  on_request: ["reserved", "available"],
  reserved: ["booked", "available"],
  booked: ["occupied", "available"],
  occupied: ["available"],
  unavailable: ["available"],
});

/* -------------------------------------------------------------------------- */
/* Booking                                                                    */
/* -------------------------------------------------------------------------- */
export type BookingState =
  | "requested"
  | "accepted"
  | "rejected"
  | "expired"
  | "cancelled"
  | "agreement_pending"
  | "signed"
  | "payment_pending"
  | "confirmed"
  | "active"
  | "completed"
  | "disputed";

export const bookingMachine = createMachine<BookingState>({
  requested: ["accepted", "rejected", "expired", "cancelled"],
  accepted: ["agreement_pending", "expired", "cancelled"],
  agreement_pending: ["signed", "cancelled"],
  signed: ["payment_pending", "cancelled"],
  payment_pending: ["confirmed", "cancelled"],
  confirmed: ["active", "disputed"],
  active: ["completed", "disputed"],
  disputed: ["completed", "cancelled"],
  completed: [],
  rejected: [],
  expired: [],
  cancelled: [],
});

/* -------------------------------------------------------------------------- */
/* Agreement                                                                  */
/* -------------------------------------------------------------------------- */
export type AgreementState =
  | "draft"
  | "sent"
  | "changes_requested"
  | "approved"
  | "signed"
  | "finalized";

export const agreementMachine = createMachine<AgreementState>({
  draft: ["sent"],
  sent: ["changes_requested", "approved"],
  changes_requested: ["sent"],
  approved: ["signed"],
  signed: ["finalized"],
  finalized: [],
});

/* -------------------------------------------------------------------------- */
/* Payment                                                                    */
/* -------------------------------------------------------------------------- */
export type PaymentState =
  | "initiated"
  | "pending"
  | "succeeded"
  | "failed"
  | "held"
  | "released"
  | "refunded";

export const paymentMachine = createMachine<PaymentState>({
  initiated: ["pending"],
  pending: ["succeeded", "failed"],
  succeeded: ["held", "refunded"],
  held: ["released", "refunded"],
  released: [],
  failed: [],
  refunded: [],
});
