import type { Person } from "../../shared/types.js";

/**
 * The two people who share this household's expenses. Hardcoded by design.
 * The ids are used as the Google Sheet column keys and in item assignments.
 */
export const USERS: Person[] = [
  { id: "ryan", name: "Ryan" },
  { id: "jo", name: "Jo" },
];

/** Look up a user by id. */
export function getUser(id: string): Person | undefined {
  return USERS.find((u) => u.id === id);
}

/** Whether the given id is a known user. */
export function isUserId(id: string): boolean {
  return USERS.some((u) => u.id === id);
}
