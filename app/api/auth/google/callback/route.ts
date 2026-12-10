import { NextResponse } from "next/server";
import { getAuthService } from "@/lib/server/auth/instance";
import {
  SESSION_COOKIE,
  createSessionTokenFor,
  sessionCookieOptions,
} from "@/lib/server/auth/context";

const STATE_COOKIE = "xp_oauth_state";

type Intent = "signup" | "login";

function destPage(intent: Intent): string {
  return intent === "signup" ? "/signup" : "/login";
}

function fail(origin: string, intent: Intent, reason: string): NextResponse {
  const target = new URL(destPage(intent), origin);
  target.searchParams.set("google", reason);
  const response = NextResponse.redirect(target, 303);
  response.cookies.set(STATE_COOKIE, "", { path: "/", maxAge: 0 });
  return response;
}

/**
 * Google OAuth callback: validates CSRF state, exchanges the code, fetches the
 * verified profile, then finds/links/creates the account and starts a session.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") ?? "";
  const [intentRaw, nonce] = state.split(":");
  const intent: Intent = intentRaw === "signup" ? "signup" : "login";

  const cookieHeader = request.headers.get("cookie") ?? "";
  const stored = /(?:^|;\s*)xp_oauth_state=([^;]+)/.exec(cookieHeader)?.[1];

  if (!code || !nonce || !stored || nonce !== stored) {
    return fail(url.origin, intent, "error");
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return fail(url.origin, intent, "unavailable");
  }

  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI ??
    new URL("/api/auth/google/callback", url.origin).toString();

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });
    if (!tokenRes.ok) return fail(url.origin, intent, "error");

    const tokens = (await tokenRes.json()) as { access_token?: string };
    if (!tokens.access_token) return fail(url.origin, intent, "error");

    const profileRes = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      { headers: { authorization: `Bearer ${tokens.access_token}` } },
    );
    if (!profileRes.ok) return fail(url.origin, intent, "error");

    const profile = (await profileRes.json()) as {
      sub?: string;
      email?: string;
      name?: string;
    };
    if (!profile.sub || !profile.email) {
      return fail(url.origin, intent, "error");
    }

    const auth = await getAuthService();
    const user = await auth.loginWithGoogle({
      sub: profile.sub,
      email: profile.email,
      name: profile.name ?? profile.email.split("@")[0],
    });

    const destination = user.role === "landlord" ? "/landlord" : "/dashboard";
    const response = NextResponse.redirect(
      new URL(destination, url.origin),
      303,
    );
    response.cookies.set(
      SESSION_COOKIE,
      createSessionTokenFor(user),
      sessionCookieOptions(),
    );
    response.cookies.set(STATE_COOKIE, "", { path: "/", maxAge: 0 });
    return response;
  } catch {
    return fail(url.origin, intent, "error");
  }
}
