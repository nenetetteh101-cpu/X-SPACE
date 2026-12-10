import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthService } from "@/lib/core/auth";
import { PgUserStore } from "@/lib/server/db/pg-user-store";
import { openTestDatabase, type TestDb } from "@/lib/server/db/testing";

// Shared request-scoped cookie jar + redirect sentinel, hoisted so the module
// mocks below can close over them.
const { jar, REDIRECT, holder } = vi.hoisted(() => ({
  jar: new Map<string, string>(),
  REDIRECT: Symbol("redirect"),
  holder: { service: null as unknown },
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      jar.has(name) ? { name, value: jar.get(name)! } : undefined,
    set: (name: string, value: string) => {
      jar.set(name, value);
    },
    delete: (name: string) => {
      jar.delete(name);
    },
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: (to: string): never => {
    throw { [REDIRECT]: to };
  },
}));

// The action imports `getAuthService()` from ./instance; back it with the
// in-process Postgres from this test instead of the Neon connection.
vi.mock("@/lib/server/auth/instance", () => ({
  getAuthService: async () => holder.service,
}));

type CreateActions = typeof import("@/lib/server/auth/actions");

let db: TestDb;

function loadActions(): Promise<CreateActions> {
  return import("@/lib/server/auth/actions");
}

function formData(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

function catchRedirect(error: unknown): string | undefined {
  if (error && typeof error === "object" && REDIRECT in error) {
    return (error as Record<symbol, string>)[REDIRECT];
  }
  return undefined;
}

function newService(): AuthService {
  return new AuthService(new PgUserStore(db));
}

beforeEach(async () => {
  jar.clear();
  db = await openTestDatabase({ seed: false });
  holder.service = newService();
  vi.stubEnv("AUTH_SECRET", "test-secret-at-least-16-characters");
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await db.close();
});

const signupFields = {
  firstName: "Ama",
  lastName: "Mensah",
  email: "ama@example.com",
  password: "secret123",
  confirmPassword: "secret123",
  role: "tenant",
};

describe("signupAction", () => {
  it("creates the account, starts a session and redirects to the dashboard", async () => {
    const { signupAction } = await loadActions();

    let redirectTo: string | undefined;
    try {
      await signupAction({}, formData(signupFields));
    } catch (error) {
      redirectTo = catchRedirect(error);
    }

    expect(redirectTo).toBe("/dashboard");
    expect(jar.get("xp_session")).toBeTruthy();

    const stored = await db.query<{
      email: string;
      password_hash: string;
      role: string;
    }>("SELECT email, password_hash, role FROM users");
    expect(stored).toHaveLength(1);
    expect(stored[0].email).toBe("ama@example.com");
    expect(stored[0].role).toBe("tenant");
    expect(stored[0].password_hash).not.toBe("secret123");
  });

  it("sends new landlords to the landlord hub", async () => {
    const { signupAction } = await loadActions();

    let redirectTo: string | undefined;
    try {
      await signupAction(
        {},
        formData({
          ...signupFields,
          email: "landlord@example.com",
          role: "landlord",
        }),
      );
    } catch (error) {
      redirectTo = catchRedirect(error);
    }

    expect(redirectTo).toBe("/landlord");
    const stored = await db.query<{ role: string }>(
      "SELECT role FROM users WHERE email = $1",
      ["landlord@example.com"],
    );
    expect(stored[0]?.role).toBe("landlord");
  });

  it("returns validation errors instead of redirecting", async () => {
    const { signupAction } = await loadActions();

    const state = await signupAction(
      {},
      formData({ ...signupFields, password: "short", confirmPassword: "short" }),
    );

    expect(state.fieldErrors?.password).toBeTruthy();
    expect(jar.has("xp_session")).toBe(false);
  });

  it("reports a duplicate email without redirecting", async () => {
    const { signupAction } = await loadActions();
    await expect(
      signupAction({}, formData(signupFields)),
    ).rejects.toBeDefined();
    jar.clear();

    const state = await signupAction({}, formData(signupFields));
    expect(state.error).toMatch(/already exists/i);
    expect(jar.has("xp_session")).toBe(false);
  });
});

describe("loginAction", () => {
  it("accepts the correct password and starts a session", async () => {
    const { signupAction, loginAction } = await loadActions();
    await expect(
      signupAction({}, formData(signupFields)),
    ).rejects.toBeDefined();
    jar.clear();

    let redirectTo: string | undefined;
    try {
      await loginAction(
        {},
        formData({ email: "ama@example.com", password: "secret123" }),
      );
    } catch (error) {
      redirectTo = catchRedirect(error);
    }

    expect(redirectTo).toBe("/dashboard");
    expect(jar.get("xp_session")).toBeTruthy();
  });

  it("rejects the wrong password", async () => {
    const { signupAction, loginAction } = await loadActions();
    await expect(
      signupAction({}, formData(signupFields)),
    ).rejects.toBeDefined();
    jar.clear();

    const state = await loginAction(
      {},
      formData({ email: "ama@example.com", password: "wrong-password" }),
    );

    expect(state.error).toMatch(/incorrect email or password/i);
    expect(jar.has("xp_session")).toBe(false);
  });

  it("rejects an unknown account", async () => {
    const { loginAction } = await loadActions();
    const state = await loginAction(
      {},
      formData({ email: "nobody@example.com", password: "secret123" }),
    );
    expect(state.error).toMatch(/incorrect email or password/i);
  });
});

describe("persistence", () => {
  it("can log in through a brand-new service instance", async () => {
    const { signupAction } = await loadActions();
    await expect(
      signupAction({}, formData(signupFields)),
    ).rejects.toBeDefined();

    // A separate service over the same database authenticates the account.
    const service = newService();
    const user = await service.logIn({
      email: "ama@example.com",
      password: "secret123",
    });
    expect(user.email).toBe("ama@example.com");
  });
});

describe("logoutAction", () => {
  it("clears the session cookie and redirects home", async () => {
    const { signupAction, logoutAction } = await loadActions();
    await expect(
      signupAction({}, formData(signupFields)),
    ).rejects.toBeDefined();
    expect(jar.get("xp_session")).toBeTruthy();

    let redirectTo: string | undefined;
    try {
      await logoutAction();
    } catch (error) {
      redirectTo = catchRedirect(error);
    }

    expect(redirectTo).toBe("/");
    const session = jar.get("xp_session");
    expect(session === undefined || session === "").toBe(true);
  });
});
