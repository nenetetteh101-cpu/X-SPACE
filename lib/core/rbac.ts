export type Role = "landlord" | "tenant" | "inspector" | "admin";

export type Action =
  | "property:create"
  | "property:update"
  | "property:delete"
  | "room:create"
  | "room:update"
  | "room:publish"
  | "booking:request"
  | "booking:accept"
  | "booking:reject"
  | "booking:cancel"
  | "agreement:create"
  | "agreement:sign"
  | "payment:initiate"
  | "payment:release"
  | "inspection:request"
  | "inspection:submit"
  | "admin:moderate"
  | "admin:manage_users";

const MATRIX: Record<Role, readonly Action[]> = {
  landlord: [
    "property:create",
    "property:update",
    "property:delete",
    "room:create",
    "room:update",
    "room:publish",
    "booking:accept",
    "booking:reject",
    "booking:cancel",
    "agreement:create",
    "agreement:sign",
    "payment:release",
  ],
  tenant: [
    "booking:request",
    "booking:cancel",
    "agreement:sign",
    "payment:initiate",
    "inspection:request",
  ],
  inspector: ["inspection:submit"],
  admin: [
    "admin:moderate",
    "admin:manage_users",
    "property:update",
    "room:update",
    "booking:cancel",
    "payment:release",
  ],
};

export function can(role: Role, action: Action): boolean {
  return MATRIX[role].includes(action);
}

export function assertCan(role: Role, action: Action): void {
  if (!can(role, action)) {
    throw new Error(`forbidden: ${role} cannot ${action}`);
  }
}
