import { google } from "googleapis";
import type { Expense } from "../../shared/types.js";
import { authorizedClient } from "./auth/google.js";

/** OAuth2 client type as provided by the googleapis package. */
type AuthClient = InstanceType<typeof google.auth.OAuth2>;

/** Header row written to every monthly tab. */
const HEADER = ["Date", "Store", "Total", "Ryan", "Jo", "Category"];

/**
 * The single shared spreadsheet that both Ryan and Jo log expenses into.
 * Configured via SHARED_SPREADSHEET_ID; falls back to the household sheet.
 */
export function sharedSpreadsheetId(): string {
  return (
    process.env.SHARED_SPREADSHEET_ID ??
    "1fpVRFVLRxrByLrpZ9-Px1Z8d3hBLrfyNdiwPL1uA0N4"
  );
}

/** The month tab name for a given ISO date string (YYYY-MM). */
export function monthTabName(isoDate: string): string {
  // isoDate is YYYY-MM-DD; the tab is the YYYY-MM prefix.
  const match = /^(\d{4})-(\d{2})/.exec(isoDate);
  if (match) return `${match[1]}-${match[2]}`;
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * Resolve the shared spreadsheet's display name using a connected user's
 * credentials. Returns null if it can't be reached (e.g. no access).
 */
export async function getSharedSpreadsheetName(
  userId: string
): Promise<string | null> {
  try {
    const auth = authorizedClient(userId);
    const sheets = google.sheets({ version: "v4", auth });
    const meta = await sheets.spreadsheets.get({
      spreadsheetId: sharedSpreadsheetId(),
      fields: "properties.title",
    });
    return meta.data.properties?.title ?? null;
  } catch (err) {
    const reason = err instanceof Error ? err.message : "unknown error";
    console.warn(
      `[sheets] could not read shared spreadsheet ${sharedSpreadsheetId()} as ${userId}: ${reason}`
    );
    return null;
  }
}

/** Ensure a `YYYY-MM` tab exists with the header row; create it if missing. */
async function ensureMonthTab(
  auth: AuthClient,
  spreadsheetId: string,
  tabName: string
): Promise<void> {
  const sheets = google.sheets({ version: "v4", auth });
  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties(title,sheetId)",
  });
  const exists = (meta.data.sheets ?? []).some(
    (s) => s.properties?.title === tabName
  );

  if (!exists) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{ addSheet: { properties: { title: tabName } } }],
      },
    });
    // Write the header row into the new tab.
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${tabName}!A1:F1`,
      valueInputOption: "RAW",
      requestBody: { values: [HEADER] },
    });
  }
}

/**
 * Append an expense as one row to the correct monthly tab of the shared
 * spreadsheet. Creates the tab (with header) if it does not exist yet.
 */
export async function appendExpense(
  userId: string,
  expense: Expense
): Promise<{ spreadsheetId: string; tab: string }> {
  const auth = authorizedClient(userId);
  const sheets = google.sheets({ version: "v4", auth });
  const spreadsheetId = sharedSpreadsheetId();
  const tab = monthTabName(expense.date);

  await ensureMonthTab(auth, spreadsheetId, tab);

  const row = [
    expense.date,
    expense.store,
    expense.total,
    expense.ryan,
    expense.jo,
    expense.category,
  ];

  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `${tab}!A:F`,
    valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values: [row] },
  });

  return { spreadsheetId, tab };
}
