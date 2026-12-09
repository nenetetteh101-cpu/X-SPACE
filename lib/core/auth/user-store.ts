import type { StoredUser } from "./types";

/** Persistence boundary for accounts. The app uses a file store; swap for Prisma later. */
export interface UserStore {
  findById(id: string): Promise<StoredUser | undefined>;
  findByEmail(email: string): Promise<StoredUser | undefined>;
  findByGoogleSub(sub: string): Promise<StoredUser | undefined>;
  create(user: StoredUser): Promise<void>;
  update(user: StoredUser): Promise<void>;
}

/** Synchronous in-memory adapter for tests and local demos. */
export class InMemoryUserStore implements UserStore {
  private readonly users = new Map<string, StoredUser>();

  async findById(id: string): Promise<StoredUser | undefined> {
    return this.users.get(id);
  }

  async findByEmail(email: string): Promise<StoredUser | undefined> {
    const normalized = email.trim().toLowerCase();
    return [...this.users.values()].find((user) => user.email === normalized);
  }

  async findByGoogleSub(sub: string): Promise<StoredUser | undefined> {
    return [...this.users.values()].find((user) => user.googleSub === sub);
  }

  async create(user: StoredUser): Promise<void> {
    if ([...this.users.values()].some((u) => u.email === user.email)) {
      throw new Error("duplicate email");
    }
    this.users.set(user.id, user);
  }

  async update(user: StoredUser): Promise<void> {
    if (!this.users.has(user.id)) throw new Error("user not found");
    this.users.set(user.id, user);
  }
}
