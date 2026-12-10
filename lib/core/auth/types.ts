import type { Role } from "../rbac";
import type { VerificationState } from "../workflows";

export interface StoredUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  /** null for accounts that only use Google sign-in. */
  passwordHash: string | null;
  googleSub?: string;
  landlordCode?: string | null;
  /** Ghana Card number after verification; absent before. */
  ghanaCardNumber?: string | null;
  /** Defaults to "unverified" when the column is missing. */
  verificationState?: VerificationState;
  verificationSubmittedAt?: string | null;
  verificationVerifiedAt?: string | null;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  landlordCode?: string | null;
  verificationState?: VerificationState;
}

export function toPublicUser(user: StoredUser): PublicUser {
  const { id, email, name, role } = user;
  return {
    id,
    email,
    name,
    role,
    landlordCode: user.landlordCode ?? null,
    verificationState: user.verificationState ?? "unverified",
  };
}
