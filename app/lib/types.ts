// Domain types for the app. Mirrors ../../shared/types.ts (kept local so the
// Expo TypeScript project stays self-contained).

export interface LineItem {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface Bill {
  merchant?: string;
  category?: string;
  currency: string;
  items: LineItem[];
  subtotal: number;
  total: number;
}

export interface AnalyzeBillResponse {
  bill: Bill;
  provider: "gemini";
  model: string;
}

export interface Person {
  id: string;
  name: string;
}

export type SplitMode = "equal" | "assign";

/** Map of line item id -> ids of people sharing that item (both => 50/50). */
export type Assignments = Record<string, string[]>;

export interface Expense {
  date: string;
  store: string;
  total: number;
  ryan: number;
  jo: number;
  category: string;
}

export interface UserAuthState {
  id: string;
  name: string;
  connected: boolean;
  email?: string;
}

export interface SharedSpreadsheet {
  id: string;
  name: string | null;
}

export interface AuthStatusResponse {
  users: UserAuthState[];
  spreadsheet: SharedSpreadsheet;
}
