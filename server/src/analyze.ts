import type { Bill } from "../../shared/types.js";
import {
  analyzeWithGemini,
  getGeminiModel,
  isGeminiConfigured,
} from "./providers/gemini.js";

export interface AnalyzeResult {
  bill: Bill;
  /** Always "gemini" in this app. */
  provider: "gemini";
  /** Provider/model label for display, e.g. "gemini-2.5-flash". */
  model: string;
  /** Wall-clock time the provider call took, in milliseconds. */
  durationMs: number;
}

function formatDuration(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`;
}

/** Analyze a till-slip image with Gemini and return a structured Bill. */
export async function analyzeBill(
  imageBuffer: Buffer,
  mimeType: string
): Promise<AnalyzeResult> {
  if (!isGeminiConfigured()) {
    throw new Error(
      "Gemini is not configured. Copy server/.env.example to server/.env and set GEMINI_API_KEY."
    );
  }

  const model = getGeminiModel();
  console.log(`[ocr] calling gemini model "${model}"…`);
  const start = performance.now();
  try {
    const bill = await analyzeWithGemini(imageBuffer, mimeType);
    const durationMs = performance.now() - start;
    console.log(
      `[ocr] gemini "${model}" succeeded in ${formatDuration(durationMs)} (${
        bill.items.length
      } items)`
    );
    return { bill, provider: "gemini", model, durationMs };
  } catch (err) {
    const durationMs = performance.now() - start;
    const reason = err instanceof Error ? err.message : "unknown error";
    console.warn(
      `[ocr] gemini "${model}" failed after ${formatDuration(
        durationMs
      )}: ${reason}`
    );
    throw err;
  }
}
