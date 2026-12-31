# <p align="center">Magic Mail</p>

<p align="center">
  <img src="frontend/public/logos/logo.png" alt="Magic Mail Logo" width="150" height="150" />
</p>

<p align="center">
  AI-powered inbox operations platform for Gmail: unsubscribe, rollup, categorization, priority marking, and daily summaries.
</p>

---

## Overview

Magic Mail is a full-stack application that helps users manage high-volume inboxes by combining Gmail API automation, Supabase persistence, and AI-powered summarization.

Core capabilities:

- Google OAuth login
- Fetch and persist user emails
- Group emails by sender/domain
- Unsubscribe using available unsubscribe links
- Delete sender emails in bulk
- Rollup sender emails into Gmail labels
- Create custom categories and auto-label matching emails
- Define priority keywords and auto-mark matching emails as `IMPORTANT`
- Generate one daily AI summary per user (DeepSeek), refreshed at 06:00 UTC

---

## System Design

### High-Level Architecture

- Frontend: Next.js App Router (`frontend/`)
- Backend API: Express + TypeScript (`backend/`)
- Persistence: Supabase (`users`, `emails`, `subscriptions`, `daily_summaries`, `categories`, `priority_keywords`)
- Identity/Auth:
  - Google OAuth for account linking
  - JWT for API authorization
- External Integrations:
  - Gmail API (`googleapis`)
  - DeepSeek API for daily summary generation

### Data Flow (Typical)

1. User authenticates via Google OAuth.
2. Backend stores/updates user tokens in Supabase.
3. Frontend calls backend with JWT bearer token.
4. Backend fetches Gmail messages and persists normalized records.
5. Backend applies automations:
   - categories -> Gmail labels
   - priority keywords -> Gmail `IMPORTANT`
6. UI pages fetch and display real data from backend.
7. Daily summary scheduler generates one latest summary per user at 06:00 UTC.

### Architecture Diagrams

#### 1) High-Level System Architecture

```mermaid
flowchart LR
  U[User Browser] --> F[Frontend - Next.js]
  F -->|JWT Bearer API Calls| B[Backend - Express API]
  B --> S[(Supabase)]
  B --> G[Gmail API]
  B --> D[DeepSeek API]
  G --> B
  D --> B
  B --> F
```

#### 2) Email Sync + Automation Flow

```mermaid
sequenceDiagram
  participant U as User
  participant F as Frontend
  participant B as Backend
  participant G as Gmail API
  participant DB as Supabase

  U->>F: Open Emails page
  F->>B: GET /emails (with JWT)
  B->>G: Fetch Gmail messages
  G-->>B: Messages
  B->>DB: Upsert emails
  B->>DB: Load categories + priority keywords
  B->>G: Apply category labels + IMPORTANT markers
  B-->>F: { ok, count, emails }
  F->>B: GET /emails/grouped
  B->>DB: Query grouped sender data
  B-->>F: grouped payload
```

#### 3) Daily Summary Scheduler Flow (06:00 UTC)

```mermaid
flowchart TD
  T[Scheduler tick every 60s] --> C{UTC time == 06:00?}
  C -- No --> T
  C -- Yes --> D{Already ran today?}
  D -- Yes --> T
  D -- No --> U[List users]
  U --> E[Load user emails from last 24h]
  E --> K[Build citations]
  K --> AI[DeepSeek summarize]
  AI --> R[Replace old summary with new]
  R --> T
```

---

## Repository Structure

```text
freemymail/
├─ backend/
│  ├─ src/
│  │  ├─ config/
│  │  ├─ controllers/
│  │  ├─ middlewares/
│  │  ├─ repositories/
│  │  ├─ routes/
│  │  └─ services/
│  ├─ package.json
│  └─ .env
├─ frontend/
│  ├─ app/
│  ├─ components/
│  ├─ sass/
│  ├─ public/
│  └─ package.json
├─ package.json
└─ README.md
```

---

## Tech Stack

### Frontend

- Next.js 16
- React 19
- TypeScript
- Redux Toolkit + Redux Persist
- SCSS

### Backend

- Node.js + Express 5
- TypeScript
- Supabase JS SDK
- Google APIs SDK
- JWT
- Morgan/CORS
- DeepSeek API integration

---

## Prerequisites

- Node.js 18+ (recommended 20+)
- npm
- Google Cloud OAuth credentials
- Supabase project
- DeepSeek API key (for AI daily summary)

---

## Installation

From project root:

```bash
npm install
```

Install backend and frontend dependencies:

```bash
cd backend && npm install
cd ../frontend && npm install
```

---

## Plans and Paddle Billing

MyMagicMail uses four monthly plans. There is no free trial.

| Plan | Price | AI credits / month | Emails per sync | Categories | Priority keywords |
| --- | ---: | ---: | ---: | ---: | ---: |
| Free | $0 | 50 | 100 | 1 | 2 |
| Starter | $7/month | 300 | 200 | 5 | 10 |
| Growth | $15/month | 1,200 | 500 | 20 | 40 |
| Pro | $29/month | 3,500 | 1,200 | 100 | 200 |

One AI credit is consumed by an AI assistant request, AI email draft generation, or an AI daily summary. Credits reset at the beginning of each calendar month and do not roll over. The backend blocks new AI work when the allowance is exhausted and exposes usage so the UI can warn at 70%.

### Paddle setup

1. Create three recurring monthly prices in Paddle for Starter, Growth, and Pro. Do not configure a trial period.
2. Copy each Paddle price ID into the matching backend environment variable.
3. Set the Paddle default payment link and approve it in Paddle Checkout settings. Enable the Starter, Growth, and Pro prices as allowed upgrade/downgrade options in Paddle Customer Portal settings.
4. Add a Paddle notification destination pointing to `https://YOUR_API_DOMAIN/subscriptions/webhook/paddle`.
5. Subscribe the notification destination to `subscription.created`, `subscription.updated`, `subscription.canceled`, `subscription.past_due`, `subscription.paused`, `subscription.resumed`, and `transaction.completed` events.
6. Copy the destination's secret key into `PADDLE_WEBHOOK_SECRET`.
7. Use a sandbox API key with `PADDLE_ENVIRONMENT=sandbox` while testing. Switch to a live API key and `PADDLE_ENVIRONMENT=production` for production.
8. From the `backend` directory, run `npm run migrate:billing` with `DATABASE_URL` configured before testing checkout or usage enforcement.

The Paddle API key needs permission to create transactions and customer portal sessions (`transaction.write` and `customer_portal_session.write`).\n\nRequired backend variables: `PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET`, `PADDLE_ENVIRONMENT`, `PADDLE_PRICE_ID_STARTER`, `PADDLE_PRICE_ID_GROWTH`, and `PADDLE_PRICE_ID_PRO`.

The authenticated API exposes `GET /subscriptions/me`, `POST /subscriptions/checkout`, and `POST /subscriptions/portal`. Paddle webhook events are signature-verified and deduplicated before subscription state is synchronized. The application never trusts a tier sent by the browser.

## Environment Variables

Create `backend/.env` with:

```env
PORT=7000

SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:7000/auth/google/callback

JWT_SECRET=

PADDLE_API_KEY=
PADDLE_WEBHOOK_SECRET=
PADDLE_ENVIRONMENT=sandbox
PADDLE_PRICE_ID_STARTER=
PADDLE_PRICE_ID_GROWTH=
PADDLE_PRICE_ID_PRO=

DEEPSEEK_API_KEY=

SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=

REDIS_URL=
FRONTEND_URL=http://localhost:3000
```

Create `frontend/.env.local` with:

```env
NEXT_PUBLIC_BACKEND_URL=http://localhost:7000
```

---

## Database Schema (Supabase)

At minimum, ensure these tables exist:

- `users`
- `emails`
- `subscriptions`
- `daily_summaries`
- `categories`
- `priority_keywords`

The app expects:

- `daily_summaries`: one latest summary per user (old replaced on new generation)
- `categories`: user label + description + extracted keywords + matched email count
- `priority_keywords`: keyword list used to mark matched emails as Gmail `IMPORTANT`

If using RLS, add policies allowing users to access only their own rows.

---

## Running the App

### Backend (development)

```bash
cd backend
npm run dev
```

### Frontend (development)

```bash
cd frontend
npm run dev
```

App URLs:

- Frontend: `http://localhost:3000`
- Backend: `http://localhost:7000` (or your configured `PORT`)

---

## Build & Production

### Backend

```bash
cd backend
npm run build
npm run start
```

### Frontend

```bash
cd frontend
npm run build
npm run start
```

---

## Backend API Surface (Current)

### Auth

- `GET /auth/google/url`
- `GET /auth/google/callback`
- `GET /auth/me`

### Emails

- `GET /emails` (fetch + save + apply automations)
- `GET /emails/grouped`
- `GET /emails/by-sender?sender=...`
- `POST /emails/unsubscribe`
- `POST /emails/rollup`
- `POST /emails/delete`

### Categories

- `GET /emails/categories`
- `POST /emails/categories`
- `DELETE /emails/categories/:id`

### Priority

- `GET /emails/priority-keywords`
- `POST /emails/priority-keywords`
- `DELETE /emails/priority-keywords/:id`

### Daily Summary

- `GET /daily-summary/latest`
- `POST /daily-summary/regenerate`

---

## Feature Behavior

### Rollup

- Creates/uses a Gmail label named by sender.
- Applies that label to sender emails.
- Removes `INBOX` label (archives).

### Delete

- Permanently deletes selected Gmail messages via batch operation.

### Unsubscribe

- Uses unsubscribe link from selected/sender emails when available.

### Categories

- User creates category label + description.
- Backend extracts keywords from description.
- Emails matching keywords in sender/subject/snippet are labeled in Gmail.

### Priority

- User adds priority keyword.
- Matching emails are marked with Gmail system label `IMPORTANT`.

### Daily Summary

- Generated from last 24h emails.
- Uses DeepSeek to create citation-aware summary text.
- Scheduled at 06:00 UTC.
- Old summary removed; only latest summary retained per user.

---

## Security Notes

- Never commit real secrets (`.env`, service role keys, OAuth secrets).
- Keep JWT secret strong and private.
- Restrict CORS origins for production domains.
- Use HTTPS in production for frontend/backend and OAuth redirect URIs.

---

## Troubleshooting

- `403` on Gmail mutations (rollup/delete):
  - Re-login with Google and re-consent required scopes.
- No daily summary:
  - Check `DEEPSEEK_API_KEY`
  - Verify `daily_summaries` table exists
  - Call `POST /daily-summary/regenerate` manually
- Frontend build error about `nprogress`:
  - Add/install `nprogress` or remove unused import in `components/progressBar.tsx`.

---

## Project Name

**Magic Mail**

