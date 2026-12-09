import { describe, expect, it } from "vitest";
import { createMachine } from "../state-machine";
import {
  agreementMachine,
  bookingMachine,
  paymentMachine,
  roomMachine,
  verificationMachine,
} from "../workflows";

describe("state machine engine", () => {
  const machine = createMachine<"a" | "b" | "c">({
    a: ["b"],
    b: ["c"],
    c: [],
  });

  it("knows valid transitions", () => {
    expect(machine.can("a", "b")).toBe(true);
    expect(machine.can("a", "c")).toBe(false);
    expect(machine.nextStates("b")).toEqual(["c"]);
  });

  it("returns the next state", () => {
    expect(machine.transition("a", "b")).toBe("b");
  });

  it("throws on illegal transitions", () => {
    expect(() => machine.transition("a", "c")).toThrow(/illegal transition/);
  });
});

describe("verification workflow", () => {
  it("supports the happy path and retries", () => {
    expect(verificationMachine.transition("unverified", "pending")).toBe(
      "pending",
    );
    expect(verificationMachine.transition("pending", "verified")).toBe(
      "verified",
    );
    expect(verificationMachine.transition("rejected", "pending")).toBe(
      "pending",
    );
  });

  it("blocks skipping verification", () => {
    expect(() =>
      verificationMachine.transition("unverified", "verified"),
    ).toThrow();
  });
});

describe("room workflow", () => {
  it("follows the listing lifecycle", () => {
    let state = roomMachine.transition("draft", "available");
    state = roomMachine.transition(state, "on_request");
    state = roomMachine.transition(state, "reserved");
    state = roomMachine.transition(state, "booked");
    state = roomMachine.transition(state, "occupied");
    expect(roomMachine.transition(state, "available")).toBe("available");
  });

  it("cannot jump from available straight to booked", () => {
    expect(() => roomMachine.transition("available", "booked")).toThrow();
  });
});

describe("booking workflow", () => {
  it("runs the full booking lifecycle", () => {
    let state = bookingMachine.transition("requested", "accepted");
    state = bookingMachine.transition(state, "agreement_pending");
    state = bookingMachine.transition(state, "signed");
    state = bookingMachine.transition(state, "payment_pending");
    state = bookingMachine.transition(state, "confirmed");
    state = bookingMachine.transition(state, "active");
    expect(bookingMachine.transition(state, "completed")).toBe("completed");
  });

  it("rejects an invalid jump", () => {
    expect(() => bookingMachine.transition("requested", "confirmed")).toThrow();
  });

  it("treats terminal states as terminal", () => {
    for (const terminal of ["completed", "rejected", "expired", "cancelled"] as const) {
      expect(bookingMachine.nextStates(terminal)).toEqual([]);
    }
  });
});

describe("agreement workflow", () => {
  it("requires approval before signing", () => {
    expect(() => agreementMachine.transition("draft", "signed")).toThrow();
    const approved = agreementMachine.transition(
      agreementMachine.transition("draft", "sent"),
      "approved",
    );
    expect(agreementMachine.transition(approved, "signed")).toBe("signed");
  });
});

describe("payment workflow", () => {
  it("supports the escrow path", () => {
    let state = paymentMachine.transition("initiated", "pending");
    state = paymentMachine.transition(state, "succeeded");
    state = paymentMachine.transition(state, "held");
    expect(paymentMachine.transition(state, "released")).toBe("released");
  });

  it("cannot release before the payment succeeds", () => {
    expect(() => paymentMachine.transition("pending", "released")).toThrow();
  });
});
