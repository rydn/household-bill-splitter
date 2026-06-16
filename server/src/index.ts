import "dotenv/config";
import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import cors from "cors";
import multer from "multer";
import { analyzeBill } from "./analyze.js";
import { enhanceForOcr } from "./imageprep.js";
import {
  buildAuthUrl,
  handleCallback,
  isGoogleConfigured,
} from "./auth/google.js";
import {
  appendExpense,
  getSharedSpreadsheetName,
  sharedSpreadsheetId,
} from "./sheets.js";
import { getUserRecord } from "./store.js";
import { USERS, isUserId } from "./users.js";
import type {
  AnalyzeBillResponse,
  ApiError,
  AuthStatusResponse,
  Expense,
} from "../../shared/types.js";

const PORT = Number(process.env.PORT ?? 3001);
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB
const APP_REDIRECT_URL =
  process.env.APP_REDIRECT_URL ?? "http://localhost:8081/settings";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Only image uploads are allowed."));
    }
  },
});

const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "ok" });
});

// --- Bill analysis -------------------------------------------------------

app.post(
  "/api/analyze-bill",
  upload.single("image"),
  async (req: Request, res: Response<AnalyzeBillResponse | ApiError>) => {
    if (!req.file) {
      res.status(400).json({ error: "No image uploaded (field 'image')." });
      return;
    }

    const reqStart = performance.now();
    const sizeKb = (req.file.size / 1024).toFixed(0);
    console.log(`[request] analyze-bill: ${req.file.mimetype}, ${sizeKb} KB`);

    try {
      // Enhance clarity (grayscale + contrast + sharpen) before OCR.
      const prepared = await enhanceForOcr(req.file.buffer, req.file.mimetype);
      const result = await analyzeBill(prepared.buffer, prepared.mimeType);
      const totalMs = Math.round(performance.now() - reqStart);
      console.log(
        `[request] done in ${totalMs}ms via ${result.provider} (${result.model}): ${result.bill.items.length} items`
      );
      res.json({
        bill: result.bill,
        provider: result.provider,
        model: result.model,
      });
    } catch (err) {
      const totalMs = Math.round(performance.now() - reqStart);
      const message =
        err instanceof Error ? err.message : "Failed to analyze the bill.";
      console.error(`[request] failed after ${totalMs}ms:`, message);
      const status = /not configured|not available/i.test(message) ? 500 : 502;
      res.status(status).json({ error: message });
    }
  }
);

// --- Auth: per-user Google OAuth ----------------------------------------

/** Start the OAuth flow for a user. Redirects the browser to Google's consent. */
app.get("/api/auth/google", (req: Request, res: Response<ApiError>) => {
  const userId = String(req.query.user ?? "");
  if (!isUserId(userId)) {
    res.status(400).json({ error: "Query param 'user' must be 'ryan' or 'jo'." });
    return;
  }
  try {
    res.redirect(buildAuthUrl(userId));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Auth start failed.";
    res.status(500).json({ error: message });
  }
});

/** OAuth callback: exchange the code, persist the refresh token, return to app. */
app.get("/api/auth/callback", async (req: Request, res: Response) => {
  const code = String(req.query.code ?? "");
  const userId = String(req.query.state ?? "");
  if (!code || !isUserId(userId)) {
    res.status(400).send("Invalid OAuth callback (missing code/state).");
    return;
  }
  try {
    await handleCallback(userId, code);
    const sep = APP_REDIRECT_URL.includes("?") ? "&" : "?";
    res.redirect(`${APP_REDIRECT_URL}${sep}connected=${userId}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : "OAuth failed.";
    res.status(502).send(`Google connection failed: ${message}`);
  }
});

/** Connection state for both users plus the shared spreadsheet. */
app.get(
  "/api/auth/status",
  async (_req: Request, res: Response<AuthStatusResponse>) => {
    const users = USERS.map((u) => {
      const record = getUserRecord(u.id);
      return {
        id: u.id,
        name: u.name,
        connected: Boolean(record.refreshToken),
        email: record.email,
      };
    });

    // Resolve the shared spreadsheet name via any connected user.
    const connected = users.find((u) => u.connected);
    const name = connected
      ? await getSharedSpreadsheetName(connected.id)
      : null;

    res.json({
      users,
      spreadsheet: { id: sharedSpreadsheetId(), name },
    });
  }
);

// --- Expenses: append a row ---------------------------------------------

function validateExpense(body: unknown): Expense | { error: string } {
  if (typeof body !== "object" || body === null) {
    return { error: "Request body must be a JSON object." };
  }
  const b = body as Record<string, unknown>;
  const date = typeof b.date === "string" ? b.date : "";
  const store = typeof b.store === "string" ? b.store.trim() : "";
  const category = typeof b.category === "string" ? b.category.trim() : "";
  const total = Number(b.total);
  const ryan = Number(b.ryan);
  const jo = Number(b.jo);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { error: "Field 'date' must be an ISO date (YYYY-MM-DD)." };
  }
  if (!store) return { error: "Field 'store' is required." };
  if (![total, ryan, jo].every((n) => Number.isFinite(n))) {
    return { error: "Fields 'total', 'ryan', 'jo' must be numbers." };
  }
  return {
    date,
    store,
    total: Math.round(total * 100) / 100,
    ryan: Math.round(ryan * 100) / 100,
    jo: Math.round(jo * 100) / 100,
    category: category || "Other",
  };
}

app.post(
  "/api/expenses",
  async (
    req: Request,
    res: Response<ApiError | { ok: true; tab: string; spreadsheetId: string }>
  ) => {
    const userId = String(
      (req.body as Record<string, unknown>)?.user ?? req.query.user ?? ""
    );
    if (!isUserId(userId)) {
      res.status(400).json({ error: "Field 'user' must be 'ryan' or 'jo'." });
      return;
    }
    const validated = validateExpense((req.body as { expense?: unknown }).expense);
    if ("error" in validated) {
      res.status(400).json({ error: validated.error });
      return;
    }
    try {
      const { spreadsheetId, tab } = await appendExpense(userId, validated);
      console.log(
        `[expense] ${userId} appended to ${tab}: ${validated.store} ${validated.total}`
      );
      res.json({ ok: true, tab, spreadsheetId });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not append expense.";
      const status = /not connected|not configured/i.test(message)
        ? 400
        : 502;
      res.status(status).json({ error: message });
    }
  }
);

// --- Generic error handler (e.g. file too large, wrong type) ------------

app.use(
  (
    err: unknown,
    _req: Request,
    res: Response<ApiError>,
    _next: NextFunction
  ) => {
    const message = err instanceof Error ? err.message : "Unexpected error.";
    res.status(400).json({ error: message });
  }
);

app.listen(PORT, () => {
  console.log(
    `Household Expense API listening on http://localhost:${PORT}` +
      (isGoogleConfigured() ? "" : "  (Google OAuth not configured)")
  );
});
