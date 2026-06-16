import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "data");
const STORE_PATH = join(DATA_DIR, "store.json");

/** Per-user persisted connection state. */
export interface UserRecord {
  /** OAuth refresh token (long-lived). Server-side only. */
  refreshToken?: string;
  /** Email of the connected Google account. */
  email?: string;
}

interface StoreShape {
  users: Record<string, UserRecord>;
}

const EMPTY: StoreShape = { users: {} };

function read(): StoreShape {
  if (!existsSync(STORE_PATH)) return structuredClone(EMPTY);
  try {
    const raw = readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoreShape>;
    return { users: parsed.users ?? {} };
  } catch {
    return structuredClone(EMPTY);
  }
}

function write(data: StoreShape): void {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), "utf8");
}

/** Get a user's persisted record (empty object if none). */
export function getUserRecord(userId: string): UserRecord {
  return read().users[userId] ?? {};
}

/** Merge a partial update into a user's record and persist it. */
export function updateUserRecord(
  userId: string,
  patch: Partial<UserRecord>
): UserRecord {
  const data = read();
  const next: UserRecord = { ...(data.users[userId] ?? {}), ...patch };
  data.users[userId] = next;
  write(data);
  return next;
}
