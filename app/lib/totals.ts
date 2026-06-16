import type { Assignments, Bill, Person } from "./types";

export interface PersonTotal {
  person: Person;
  /** Sum of this person's share of assigned items (tax already included). */
  subtotal: number;
}

export interface BillTotals {
  perPerson: PersonTotal[];
  /** Value of items that have no assignee (the remainder). */
  unassigned: number;
  /** Sum of all assigned item shares. */
  assignedSubtotal: number;
  /** assignedSubtotal + unassigned (all items). */
  itemsTotal: number;
}

/**
 * Compute per-person totals for "assign per item" mode.
 *
 * - Each assigned item is split evenly across its assignees (both => 50/50).
 * - Tax is already included in item prices.
 * - Items with no assignee accumulate into `unassigned`.
 */
export function computeTotals(
  bill: Bill,
  people: Person[],
  assignments: Assignments
): BillTotals {
  const subtotals = new Map<string, number>();
  people.forEach((p) => subtotals.set(p.id, 0));

  let unassigned = 0;
  let assignedSubtotal = 0;

  for (const item of bill.items) {
    const assignees = assignments[item.id] ?? [];
    if (assignees.length === 0) {
      unassigned += item.totalPrice;
      continue;
    }
    const share = item.totalPrice / assignees.length;
    for (const personId of assignees) {
      subtotals.set(personId, (subtotals.get(personId) ?? 0) + share);
      assignedSubtotal += share;
    }
  }

  const perPerson: PersonTotal[] = people.map((person) => ({
    person,
    subtotal: round2(subtotals.get(person.id) ?? 0),
  }));

  return {
    perPerson,
    unassigned: round2(unassigned),
    assignedSubtotal: round2(assignedSubtotal),
    itemsTotal: round2(assignedSubtotal + unassigned),
  };
}

/** Equal split: half of the bill total each (ryan keeps any rounding cent). */
export function equalSplit(total: number): { ryan: number; jo: number } {
  const t = round2(total);
  const ryan = round2(t / 2);
  const jo = round2(t - ryan);
  return { ryan, jo };
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
