import type { Role } from "../rbac";

export interface StoredUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  /** null for accounts that only use Google sign-in. */
  passwordHash: string | null;
  googleSub?: string;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export function toPublicUser(user: StoredUser): PublicUser {
  const { id, email, name, role } = user;
  return { id, email, name, role };
}
