// Shared domain types used by the server (and mirrored by the Expo app).

/** A single line item extracted from a till slip. */
export interface LineItem {
  /** Stable identifier assigned by the server after extraction. */
  id: string;
  /** Human-readable item name, e.g. "Full Cream Milk 2L". */
  name: string;
  /** Quantity purchased. Defaults to 1 when not present on the slip. */
  quantity: number;
  /** Price for a single unit, in the slip's currency. */
  unitPrice: number;
  /** Total price for this line (usually quantity * unitPrice). */
  totalPrice: number;
}

/** A structured representation of a scanned till slip. */
export interface Bill {
  /** Store / merchant name, if detected (e.g. "Woolworths"). */
  merchant?: string;
  /** Suggested expense category (e.g. "Groceries"). User-editable. */
  category?: string;
  /** ISO-4217 currency code, e.g. "ZAR". Defaults to "ZAR" when undetected. */
  currency: string;
  /** Extracted line items. */
  items: LineItem[];
  /** Sum of all line item totals as printed on the slip, if available. */
  subtotal: number;
  /** Grand total as printed on the slip, if available. Tax is included in prices. */
  total: number;
}

/** Response shape for the analyze-bill endpoint. */
export interface AnalyzeBillResponse {
  bill: Bill;
  /** Which OCR provider produced the result. Always "gemini" in this app. */
  provider: "gemini";
  /** Provider/model label, e.g. "gemini-2.5-flash". */
  model: string;
}

/** A person who can be assigned items. Hardcoded to Ryan & Jo. */
export interface Person {
  id: string;
  name: string;
}

/** How a bill total is divided between people. */
export type SplitMode = "equal" | "assign";

/** Map of line item id -> ids of people sharing that item (both => 50/50). */
export type Assignments = Record<string, string[]>;

/** A finalized expense row appended to the Google Sheet. */
export interface Expense {
  /** ISO date (YYYY-MM-DD) the expense occurred / was captured. */
  date: string;
  /** Store / merchant name. */
  store: string;
  /** Grand total for the bill. */
  total: number;
  /** Ryan's share of the total. */
  ryan: number;
  /** Jo's share of the total. */
  jo: number;
  /** Expense category. */
  category: string;
}

/** Per-user Google connection state returned by the auth status endpoint. */
export interface UserAuthState {
  /** User id ("ryan" | "jo"). */
  id: string;
  /** Display name. */
  name: string;
  /** Whether this user has connected their Google account. */
  connected: boolean;
  /** Email of the connected Google account, if known. */
  email?: string;
}

/** The single shared spreadsheet both users log into. */
export interface SharedSpreadsheet {
  /** Spreadsheet id. */
  id: string;
  /** Display name, or null if it could not be resolved yet. */
  name: string | null;
}

/** Response shape for GET /api/auth/status. */
export interface AuthStatusResponse {
  users: UserAuthState[];
  spreadsheet: SharedSpreadsheet;
}

/** Error response shape for API failures. */
export interface ApiError {
  error: string;
}
