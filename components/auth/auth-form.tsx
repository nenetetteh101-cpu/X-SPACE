"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { loginAction, signupAction } from "@/lib/server/auth/actions";
import { INITIAL_AUTH_STATE } from "./form-state";
import { GoogleIcon } from "./google-icon";
import styles from "./auth-form.module.css";

export type AuthMode = "signup" | "login";

interface AuthFormProps {
  mode: AuthMode;
}

const GOOGLE_NOTICES: Record<string, string> = {
  unavailable:
    "Google sign-in isn't configured on this deployment. Add your Google OAuth credentials to enable it.",
  error: "Google sign-in didn't complete. Please try again.",
};

export function AuthForm({ mode }: AuthFormProps) {
  const isSignup = mode === "signup";
  const action = isSignup ? signupAction : loginAction;
  const [state, formAction, pending] = useActionState(
    action,
    INITIAL_AUTH_STATE,
  );
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const google = params.get("google");
    if (!google) return;

    setNotice(GOOGLE_NOTICES[google] ?? GOOGLE_NOTICES.error);
    // Drop the status param so a refresh doesn't re-show the notice.
    window.history.replaceState({}, "", window.location.pathname);
  }, []);

  const formError =
    state.error ??
    (state.fieldErrors ? Object.values(state.fieldErrors)[0] : null);

  return (
    <form
      className={styles.form}
      action={formAction}
      noValidate
      aria-label={isSignup ? "Create an X-Pace account" : "Log in to X-Pace"}
    >
      <h1 className={styles.title}>{isSignup ? "Register" : "Welcome back"}</h1>
      <p className={styles.message}>
        {isSignup
          ? "Sign up now and get full access to X-Pace."
          : "Log in to manage your listings and rentals."}
      </p>

      <a
        className={styles.google}
        href={`/api/auth/google?intent=${mode}`}
        rel="nofollow"
      >
        <GoogleIcon className={styles.googleIcon} />
        {isSignup ? "Sign up with Google" : "Log in with Google"}
      </a>

      <div className={styles.divider}>or</div>

      {notice && (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      )}

      {isSignup && (
        <div className={styles.row}>
          <label>
            <input
              className={styles.input}
              type="text"
              name="firstName"
              placeholder=" "
              autoComplete="given-name"
              required
            />
            <span>Firstname</span>
          </label>
          <label>
            <input
              className={styles.input}
              type="text"
              name="lastName"
              placeholder=" "
              autoComplete="family-name"
              required
            />
            <span>Lastname</span>
          </label>
        </div>
      )}

      <label>
        <input
          className={styles.input}
          type="email"
          name="email"
          placeholder=" "
          autoComplete="email"
          required
        />
        <span>Email</span>
      </label>

      <label>
        <input
          className={styles.input}
          type="password"
          name="password"
          placeholder=" "
          autoComplete={isSignup ? "new-password" : "current-password"}
          required
        />
        <span>Password</span>
      </label>

      {isSignup && (
        <>
          <label>
            <input
              className={styles.input}
              type="password"
              name="confirmPassword"
              placeholder=" "
              autoComplete="new-password"
              required
            />
            <span>Confirm password</span>
          </label>

          <div className={styles.roles} role="radiogroup" aria-label="I am a">
            <label className={styles.roleOption}>
              <input type="radio" name="role" value="tenant" defaultChecked />
              <span>Tenant</span>
            </label>
            <label className={styles.roleOption}>
              <input type="radio" name="role" value="landlord" />
              <span>Landlord</span>
            </label>
          </div>
        </>
      )}

      {formError && (
        <p className={styles.error} role="alert">
          {formError}
        </p>
      )}

      <button className={styles.submit} type="submit" disabled={pending}>
        {pending
          ? "Please wait…"
          : isSignup
            ? "Create account"
            : "Log in"}
      </button>

      <p className={styles.signin}>
        {isSignup ? (
          <>
            Already have an account? <Link href="/login">Log in</Link>
          </>
        ) : (
          <>
            New to X-Pace? <Link href="/signup">Create an account</Link>
          </>
        )}
      </p>
    </form>
  );
}
