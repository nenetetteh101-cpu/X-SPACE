import { describe, expect, it } from "vitest";
import { AuthService } from "../auth-service";
import { AuthError } from "../errors";
import { InMemoryUserStore } from "../user-store";

const NOW = new Date("2026-01-01T00:00:00Z");

function setup() {
  const store = new InMemoryUserStore();
  const service = new AuthService(store, {
    now: () => NOW,
    generateId: (() => {
      let n = 0;
      return () => `user-${++n}`;
    })(),
  });
  return { store, service };
}

const signupInput = {
  firstName: "Ama",
  lastName: "Mensah",
  email: "Ama@Example.com",
  password: "secret123",
};

describe("auth service", () => {
  it("signs up a user with a normalized email and hashed password", async () => {
    const { store, service } = setup();
    const user = await service.signUp(signupInput);

    expect(user.email).toBe("ama@example.com");
    expect(user.name).toBe("Ama Mensah");
    expect(user.role).toBe("tenant");
    expect(user.passwordHash).not.toBe("secret123");
    expect(await store.findById(user.id)).toMatchObject({
      id: "user-1",
      email: "ama@example.com",
    });
  });

  it("rejects duplicate emails (case-insensitive)", async () => {
    const { service } = setup();
    await service.signUp(signupInput);
    await expect(
      service.signUp({ ...signupInput, email: "ama@example.com" }),
    ).rejects.toMatchObject({ code: "email_taken" });
  });

  it("logs in with the correct password", async () => {
    const { service } = setup();
    await service.signUp(signupInput);
    const user = await service.logIn({
      email: "ama@example.com",
      password: "secret123",
    });
    expect(user.name).toBe("Ama Mensah");
  });

  it("rejects an incorrect password and unknown email", async () => {
    const { service } = setup();
    await service.signUp(signupInput);

    await expect(
      service.logIn({ email: "ama@example.com", password: "wrong" }),
    ).rejects.toBeInstanceOf(AuthError);

    await expect(
      service.logIn({ email: "nobody@example.com", password: "secret123" }),
    ).rejects.toMatchObject({ code: "invalid_credentials" });
  });

  it("remembers the chosen role", async () => {
    const { service } = setup();
    const user = await service.signUp({ ...signupInput, role: "landlord" });
    expect(user.role).toBe("landlord");
  });

  it("creates a Google account once and returns it on later logins", async () => {
    const { store, service } = setup();
    const first = await service.loginWithGoogle({
      sub: "google-1",
      email: "kofi@example.com",
      name: "Kofi Boateng",
    });
    expect(first.googleSub).toBe("google-1");
    expect(first.passwordHash).toBeNull();

    const second = await service.loginWithGoogle({
      sub: "google-1",
      email: "kofi@example.com",
      name: "Kofi Boateng",
    });
    expect(second.id).toBe(first.id);
    expect(await store.findByGoogleSub("google-1")).toMatchObject({
      id: first.id,
    });
  });

  it("links Google to an existing email account", async () => {
    const { service } = setup();
    const existing = await service.signUp(signupInput);
    const linked = await service.loginWithGoogle({
      sub: "google-2",
      email: "ama@example.com",
      name: "Ama Mensah",
    });
    expect(linked.id).toBe(existing.id);
    expect(linked.googleSub).toBe("google-2");
  });
});
