import { google } from "googleapis";
import { getUserRecord, updateUserRecord } from "../store.js";
import { isUserId } from "../users.js";

/** OAuth2 client type as provided by the googleapis package (avoids dual
 * google-auth-library version clashes). */
type AuthClient = InstanceType<typeof google.auth.OAuth2>;

/**
 * Per-user Google OAuth 2.0 (auth-code flow). Each user (Ryan & Jo) signs in
 * individually; we persist their refresh token and use it to act on their behalf.
 */

const SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/userinfo.email",
  "openid",
];

function serverBaseUrl(): string {
  return process.env.SERVER_BASE_URL ?? `http://localhost:${process.env.PORT ?? 3001}`;
}

/** The OAuth redirect URI registered in Google Cloud Console. */
export function redirectUri(): string {
  return `${serverBaseUrl()}/api/auth/callback`;
}

/** Whether Google OAuth credentials are configured. */
export function isGoogleConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_CLIENT_ID !== "your-google-client-id"
  );
}

/** Create a bare OAuth2 client (no credentials set). */
function baseClient(): AuthClient {
  if (!isGoogleConfigured()) {
    throw new Error(
      "Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env."
    );
  }
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    redirectUri()
  );
}

/**
 * Build the Google consent URL for a user. The `userId` is round-tripped via
 * the OAuth `state` parameter so the callback knows whose token to store.
 */
export function buildAuthUrl(userId: string): string {
  const client = baseClient();
  return client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent", // force a refresh token every time
    scope: SCOPES,
    state: userId,
    include_granted_scopes: true,
  });
}

/**
 * Exchange an auth code for tokens, look up the account email, and persist the
 * refresh token for the given user.
 */
export async function handleCallback(
  userId: string,
  code: string
): Promise<{ email?: string }> {
  if (!isUserId(userId)) {
    throw new Error(`Unknown user "${userId}".`);
  }
  const client = baseClient();
  const { tokens } = await client.getToken(code);
  client.setCredentials(tokens);

  let email: string | undefined;
  try {
    const oauth2 = google.oauth2({ version: "v2", auth: client });
    const me = await oauth2.userinfo.get();
    email = me.data.email ?? undefined;
  } catch {
    // email is best-effort; ignore failures.
  }

  const patch: { refreshToken?: string; email?: string } = { email };
  // A refresh token is only returned on first consent unless prompt=consent.
  if (tokens.refresh_token) patch.refreshToken = tokens.refresh_token;
  updateUserRecord(userId, patch);

  return { email };
}

/**
 * Build an authenticated OAuth2 client for a user from their stored refresh
 * token. Throws if the user has not connected.
 */
export function authorizedClient(userId: string): AuthClient {
  const record = getUserRecord(userId);
  if (!record.refreshToken) {
    throw new Error(
      `User "${userId}" has not connected their Google account yet.`
    );
  }
  const client = baseClient();
  client.setCredentials({ refresh_token: record.refreshToken });
  return client;
}
