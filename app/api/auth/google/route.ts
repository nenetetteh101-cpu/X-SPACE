import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  createSessionTokenFor,
  sessionCookieOptions,
} from "@/lib/server/auth/context";
import { getAuthService } from "@/lib/server/auth/instance";

const STATE_COOKIE = "xp_oauth_state";

type Intent = "signup" | "login";

function destPage(intent: Intent): string {
  return intent === "signup" ? "/signup" : "/login";
}

function backTo(request: Request, intent: Intent, reason: string) {
  const url = new URL(request.url);
  const target = new URL(destPage(intent), url.origin);
  target.searchParams.set("google", reason);
  return NextResponse.redirect(target, 303);
}

/**
 * Development-only stand-in for the Google consent screen. Creates/reuses a
 * local demo account and starts a session so the whole flow is exercisable
 * without OAuth credentials. Never reached in production.
 */
async function devDemoSignIn(request: Request) {
  const auth = await getAuthService();
  const user = await auth.loginWithGoogle({
    sub: "dev-demo-google",
    email: "demo.google@xpace.local",
    name: "Google Demo",
  });
  const response = NextResponse.redirect(
    new URL("/dashboard", request.url),
    303,
  );
  response.cookies.set(
    SESSION_COOKIE,
    createSessionTokenFor(user),
    sessionCookieOptions(),
  );
  return response;
}

/**
 * Starts the Google OAuth consent flow.
 *
 * - With `GOOGLE_CLIENT_ID` set: redirects to Google's real consent screen.
 * - Without it, in development: signs in a local demo account so the button
 *   still works end to end.
 * - Without it, in production: returns to the form with a clear notice.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const intent: Intent =
    url.searchParams.get("intent") === "signup" ? "signup" : "login";
  const clientId = process.env.GOOGLE_CLIENT_ID;

  if (!clientId) {
    if (process.env.NODE_ENV !== "production") {
      return devDemoSignIn(request);
    }
    return backTo(request, intent, "unavailable");
  }

  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI ??
    new URL("/api/auth/google/callback", url.origin).toString();
  const nonce = randomBytes(16).toString("hex");

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", `${intent}:${nonce}`);
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "select_account");

  const response = new NextResponse(null, {
    status: 302,
    headers: { Location: authUrl.toString() },
  });
  response.headers.append(
    "Set-Cookie",
    `${STATE_COOKIE}=${nonce}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${
      url.protocol === "https:" ? "; Secure" : ""
    }`,
  );
  return response;
}
