import { Platform } from "react-native";
import type {
  AnalyzeBillResponse,
  AuthStatusResponse,
  Expense,
} from "./types";

/** Base URL of the backend. Configured via EXPO_PUBLIC_API_URL. */
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

/** A picked image asset (from expo-image-picker). */
export interface PickedImage {
  uri: string;
  mimeType?: string;
  fileName?: string;
}

async function toFormData(image: PickedImage): Promise<FormData> {
  const form = new FormData();
  const type = image.mimeType ?? "image/jpeg";
  const name = image.fileName ?? `bill.${type.split("/")[1] ?? "jpg"}`;

  if (Platform.OS === "web") {
    // On web the uri is a blob/object URL; fetch it into a Blob to upload.
    const blob = await fetch(image.uri).then((r) => r.blob());
    form.append("image", blob, name);
  } else {
    // React Native FormData accepts a { uri, name, type } object.
    form.append("image", { uri: image.uri, name, type } as unknown as Blob);
  }
  return form;
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    if (data.error) return data.error;
  } catch {
    // ignore
  }
  return `${fallback} (${res.status}).`;
}

/** Upload a till-slip image and return the parsed bill. */
export async function analyzeBill(
  image: PickedImage
): Promise<AnalyzeBillResponse> {
  const form = await toFormData(image);

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/analyze-bill`, {
      method: "POST",
      body: form,
    });
  } catch {
    throw new Error("Could not reach the server. Is the backend running?");
  }

  if (!res.ok) {
    throw new Error(await readError(res, "Analysis failed"));
  }
  return (await res.json()) as AnalyzeBillResponse;
}

/** Fetch both users' Google connection state plus the shared spreadsheet. */
export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/auth/status`);
  } catch {
    throw new Error("Could not reach the server. Is the backend running?");
  }
  if (!res.ok) throw new Error(await readError(res, "Status request failed"));
  return (await res.json()) as AuthStatusResponse;
}

/** URL that starts the Google OAuth flow for a user. */
export function authStartUrl(userId: string): string {
  return `${API_URL}/api/auth/google?user=${encodeURIComponent(userId)}`;
}

/** Append a finalized expense to the shared spreadsheet as the given user. */
export async function submitExpense(
  userId: string,
  expense: Expense
): Promise<{ tab: string }> {
  const res = await fetch(`${API_URL}/api/expenses`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user: userId, expense }),
  });
  if (!res.ok) throw new Error(await readError(res, "Could not save expense"));
  return (await res.json()) as { tab: string };
}
