/**
 * Google sign-in helpers.
 *
 * Better Auth sends a failed Google sign-in back to the portal's login page with ?error=<code>
 * (errorCallbackURL). The state cookie lives 5 minutes, so a slow consent screen, a double click or
 * a second tab gives "state_mismatch": that is not a real fault, the user just starts again.
 */
import type { Translate } from "@/i18n";

const RESTART_CODES = new Set([
  "state_mismatch",
  "state_not_found",
  "state_invalid",
  "state_security_mismatch",
  "please_restart_the_process",
  "payload_expired",
  "no_code",
  "invalid_code",
]);

/** Readable message for the ?error= code Better Auth / Google put on the login URL. */
export function oauthErrorMessage(code: string, t: Translate): string {
  const c = code.trim().toLowerCase();
  if (RESTART_CODES.has(c)) {
    return t("Sign-in with Google timed out or was started twice (for example in two tabs). Please try again.");
  }
  if (c === "access_denied") return t("Google sign-in was cancelled. Choose an account and allow access to continue.");
  if (c === "account_not_linked" || c === "unable_to_link_account") {
    return t("This email already has a StarPay account that is not linked to Google. Sign in with email and password.");
  }
  if (c === "signup_disabled" || c === "user_creation_failed") {
    return t("No StarPay account could be created for this Google account. Create an account with email first, or contact support.");
  }
  if (c === "email_not_found" || c === "email_doesn't_match") {
    return t("Google did not share an email address for this account, so you cannot sign in with it.");
  }
  return t("Google sign-in failed ({code}). Please try again.", { code: c || "unknown" });
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
export const isLoopbackHost = (host: string) => LOOPBACK.has(host.toLowerCase()) || /^127\./.test(host);

/**
 * Google returns to the server's BETTER_AUTH_URL (the redirect_uri in the Google URL), and the
 * sign-in's state cookie was set on the API host this page called. When those host names differ
 * (portal opened at 127.0.0.1 or a LAN IP while the server is set up for localhost) the cookie is
 * missing on return and sign-in always fails. Returns both hosts in that case, otherwise null.
 */
export function googleHostMismatch(googleUrl: string, apiBaseUrl: string): { returnHost: string; apiHost: string } | null {
  try {
    const redirectUri = new URL(googleUrl).searchParams.get("redirect_uri");
    if (!redirectUri) return null;
    const returnHost = new URL(redirectUri).hostname;
    const apiHost = new URL(apiBaseUrl).hostname;
    if (!returnHost || !apiHost || returnHost.toLowerCase() === apiHost.toLowerCase()) return null;
    return { returnHost, apiHost };
  } catch {
    return null;
  }
}

/** The same portal page on another host name (keeps protocol, port, path and query). */
export function samePageOnHost(href: string, host: string): string {
  const u = new URL(href);
  u.hostname = host;
  return u.toString();
}
