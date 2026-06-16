import type { Bill } from "./types";

/**
 * A tiny module-level holder used to pass the analyzed Bill from the capture
 * screen to the review screen without serializing it through URL params.
 */
let currentBill: Bill | null = null;

export function setCurrentBill(bill: Bill): void {
  currentBill = bill;
}

export function getCurrentBill(): Bill | null {
  return currentBill;
}

export function clearCurrentBill(): void {
  currentBill = null;
}
