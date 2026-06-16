# Household Expense Capturer

Photograph a retail till slip, extract the line items with **Google Gemini**,
split them between **Ryan & Jo** (equally, or item-by-item with shared items
split 50/50), then append a row to a **monthly tab** in one shared Google Sheet
via **per-user Google OAuth**.

- **app/** – Expo (expo-router) client. Runs on web, iOS and Android.
- **server/** – Express + TypeScript API. Holds the Gemini key and Google
  OAuth secret, talks to the Sheets API, and persists per-user tokens locally.
- **shared/** – Domain types shared by the server (mirrored in `app/lib/types.ts`).

## Architecture

```mermaid
flowchart LR
  A[Expo app web/iOS/Android] -->|photo| B[Node backend]
  B -->|Gemini 2.5| C[(structured Bill)]
  A -->|sign in per user| B
  A -->|confirmed split| B
  B -->|OAuth + Sheets API| D[(Chosen Google Sheet: monthly tabs)]
```

The sheet gets one row per expense in a `YYYY-MM` tab with columns:

| Date | Store | Total | Ryan | Jo | Category |
| ---- | ----- | ----- | ---- | -- | -------- |

New monthly tabs (and their header row) are created automatically.

## Prerequisites

- Node.js 20+
- A **Gemini API key** – https://aistudio.google.com/apikey
- A **Google OAuth 2.0 Client** (type: *Web application*) from the
  [Google Cloud Console](https://console.cloud.google.com/apis/credentials),
  with the **Google Sheets API** enabled.
  Add this Authorized redirect URI:
  `http://localhost:3001/api/auth/callback`
- The **shared spreadsheet** both users write to. Set its id via
  `SHARED_SPREADSHEET_ID` in `server/.env` (find it in the sheet URL:
  `https://docs.google.com/spreadsheets/d/<ID>/edit`). Both Google accounts
  must have edit access to it.

## Setup

```bash
# 1. Install everything
npm install            # root (concurrently)
npm run install:all    # server + app

# 2. Configure the backend
cp server/.env.example server/.env
#   set GEMINI_API_KEY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, SHARED_SPREADSHEET_ID

# 3. Configure the app (optional – defaults to http://localhost:3001)
cp app/.env.example app/.env
```

## Run

```bash
npm run dev          # server + app together
# or individually:
npm run dev:server   # http://localhost:3001
npm run dev:app      # Expo dev server (press w for web)
npm run dev:web      # Expo straight to web
```

## First-run flow

1. Open **Settings** in the app.
2. **Ryan** taps *Connect Google* and signs in.
3. **Jo** taps *Connect Google* and signs in.
4. Back on the capture screen, take a photo of a till slip → *Analyze*.
5. Edit the store/category, choose **Split equally** or **Assign items**,
   pick who is logging it, then **Confirm & save** — the row lands in the
   shared spreadsheet's `YYYY-MM` tab.

## Notes

- Gemini key, Google client secret, and per-user refresh tokens live only on the
  server. Tokens are stored in `server/data/` (gitignored). No external database.
- Everyone writes to the single spreadsheet set by `SHARED_SPREADSHEET_ID`.
- People are hardcoded to Ryan & Jo (`server/src/users.ts`, `app/lib/people.ts`).
- Currency defaults to ZAR (R).
