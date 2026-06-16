import type { Person } from "./types";

/** The two people who share this household's expenses. Ids match the server. */
export const PEOPLE: Person[] = [
  { id: "ryan", name: "Ryan" },
  { id: "jo", name: "Jo" },
];

export function personName(id: string): string {
  return PEOPLE.find((p) => p.id === id)?.name ?? id;
}
