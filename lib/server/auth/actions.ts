"use server";

import { redirect } from "next/navigation";
import type { AuthFormState } from "@/components/auth/form-state";
import {
  AuthError,
  validateLogin,
  validateSignup,
} from "@/lib/core/auth";
import { clearSession, createSession } from "./context";
import { getAuthService } from "./instance";

export async function loginAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  const fieldErrors = validateLogin({ email, password });
  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors };
  }

  try {
    const auth = await getAuthService();
    const user = await auth.logIn({ email, password });
    await createSession(user);
  } catch (error) {
    if (error instanceof AuthError) return { error: error.message };
    throw error;
  }

  redirect("/dashboard");
}

export async function signupAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const firstName = String(formData.get("firstName") ?? "");
  const lastName = String(formData.get("lastName") ?? "");
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  const role = formData.get("role") === "landlord" ? "landlord" : "tenant";

  const fieldErrors = validateSignup({
    firstName,
    lastName,
    email,
    password,
    confirmPassword,
  });
  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors };
  }

  try {
    const auth = await getAuthService();
    const user = await auth.signUp({
      firstName,
      lastName,
      email,
      password,
      role,
    });
    await createSession(user);
  } catch (error) {
    if (error instanceof AuthError) return { error: error.message };
    throw error;
  }

  redirect("/dashboard");
}

export async function logoutAction(): Promise<void> {
  await clearSession();
  redirect("/");
}
