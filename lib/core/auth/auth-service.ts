import { randomUUID } from "node:crypto";
import type { Role } from "../rbac";
import { AuthError } from "./errors";
import { hashPassword, verifyPassword } from "./password";
import type { StoredUser } from "./types";
import type { UserStore } from "./user-store";

export interface AuthServiceOptions {
  now?: () => Date;
  generateId?: () => string;
}

/**
 * Account + credential logic, independent of HTTP, cookies and the UI.
 * Sessions are created by the caller from the returned user.
 */
export class AuthService {
  private readonly now: () => Date;
  private readonly generateId: () => string;

  constructor(
    private readonly store: UserStore,
    options: AuthServiceOptions = {},
  ) {
    this.now = options.now ?? (() => new Date());
    this.generateId = options.generateId ?? (() => randomUUID());
  }

  async signUp(input: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    role?: Role;
  }): Promise<StoredUser> {
    const email = input.email.trim().toLowerCase();
    if (await this.store.findByEmail(email)) {
      throw new AuthError(
        "email_taken",
        "An account with this email already exists.",
      );
    }

    const passwordHash = await hashPassword(input.password);
    const user: StoredUser = {
      id: this.generateId(),
      email,
      name: `${input.firstName.trim()} ${input.lastName.trim()}`.trim(),
      role: input.role ?? "tenant",
      passwordHash,
      createdAt: this.now().toISOString(),
    };

    try {
      await this.store.create(user);
    } catch {
      throw new AuthError(
        "email_taken",
        "An account with this email already exists.",
      );
    }
    return user;
  }

  async logIn(input: { email: string; password: string }): Promise<StoredUser> {
    const user = await this.store.findByEmail(input.email.trim().toLowerCase());
    if (!user?.passwordHash) {
      throw new AuthError(
        "invalid_credentials",
        "Incorrect email or password.",
      );
    }

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      throw new AuthError(
        "invalid_credentials",
        "Incorrect email or password.",
      );
    }
    return user;
  }

  /** Finds, links or creates an account from a verified Google profile. */
  async loginWithGoogle(input: {
    sub: string;
    email: string;
    name: string;
  }): Promise<StoredUser> {
    const bySub = await this.store.findByGoogleSub(input.sub);
    if (bySub) return bySub;

    const email = input.email.trim().toLowerCase();
    const byEmail = await this.store.findByEmail(email);
    if (byEmail) {
      const linked: StoredUser = { ...byEmail, googleSub: input.sub };
      await this.store.update(linked);
      return linked;
    }

    const user: StoredUser = {
      id: this.generateId(),
      email,
      name: input.name.trim() || email,
      role: "tenant",
      passwordHash: null,
      googleSub: input.sub,
      createdAt: this.now().toISOString(),
    };
    await this.store.create(user);
    return user;
  }

  async findById(id: string): Promise<StoredUser | undefined> {
    return this.store.findById(id);
  }
}
