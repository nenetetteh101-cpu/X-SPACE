import { describe, expect, it } from "vitest";
import { assertCan, can } from "../rbac";

describe("rbac", () => {
  it("lets tenants request bookings but not accept them", () => {
    expect(can("tenant", "booking:request")).toBe(true);
    expect(can("tenant", "booking:accept")).toBe(false);
  });

  it("lets landlords manage listings and accept bookings", () => {
    expect(can("landlord", "room:create")).toBe(true);
    expect(can("landlord", "booking:accept")).toBe(true);
    expect(can("landlord", "booking:request")).toBe(false);
  });

  it("keeps inspectors scoped to inspections", () => {
    expect(can("inspector", "inspection:submit")).toBe(true);
    expect(can("inspector", "booking:accept")).toBe(false);
  });

  it("gives admins moderation powers", () => {
    expect(can("admin", "admin:manage_users")).toBe(true);
    expect(can("admin", "payment:release")).toBe(true);
    expect(can("admin", "booking:request")).toBe(false);
  });

  it("assertCan throws with a clear message", () => {
    expect(() => assertCan("tenant", "admin:manage_users")).toThrow(
      /tenant cannot admin:manage_users/,
    );
    expect(() => assertCan("landlord", "booking:accept")).not.toThrow();
  });
});
