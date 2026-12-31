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

## Docker and Kubernetes Deployment

The repository includes production-oriented containers for the Next.js frontend and Express API, a local Docker Compose stack, Kubernetes manifests, and a GitHub Actions workflow that builds and publishes both images to GitHub Container Registry (GHCR).

### Container architecture

- Frontend: Next.js standalone server on port `3000`.
- Backend: Express API on port `7000`.
- Database: Supabase/PostgreSQL remains an external managed service; the containers do not start a second database or run schema migrations automatically.
- Images use multi-stage Node.js 22 builds, lockfile-based `npm ci`, non-root runtime users, minimal production dependencies, Docker health checks, and BuildKit dependency caching.
- The image workflow attaches an SBOM and build provenance to published images.

### Run locally with Docker Compose

Requirements: Docker Engine/Desktop with Docker Compose v2.

1. Create `backend/.env` using the environment variable list in the Environment Variables section. Keep real credentials out of Git.
2. Create a root `.env` file and set the browser-reachable backend URL:

```env
NEXT_PUBLIC_BACKEND_URL=http://localhost:7000
FRONTEND_URL=http://localhost:3000
BETTER_AUTH_URL=http://localhost:7000
```

3. Build and start both services:

```bash
docker compose up --build -d
docker compose ps
docker compose logs -f backend frontend
```

4. Open the frontend at `http://localhost:3000`. The API is available at `http://localhost:7000`; liveness and readiness checks are `/health/live` and `/health/ready`.
5. Stop the stack with `docker compose down`.

Compose expects a reachable Supabase/PostgreSQL database and the normal third-party credentials in `backend/.env`. It intentionally does not create a local database or Redis instance, and it waits for backend readiness before starting the frontend.

### Build images manually

Run from the repository root:

```bash
docker build -t mymagicmail-backend:local ./backend
docker build --build-arg NEXT_PUBLIC_BACKEND_URL=https://api.example.com -t mymagicmail-frontend:local ./frontend
```

Replace the example API URL with the public API origin before building a deployable frontend image. `NEXT_PUBLIC_BACKEND_URL` is embedded into the browser bundle at build time; changing a Kubernetes runtime environment variable will not change that compiled URL.

### Automated image publishing

The `.github/workflows/container-images.yml` workflow:

- Builds both images on pull requests without publishing them.
- Publishes images to `ghcr.io/latifiss/sweepmymail-backend` and `ghcr.io/latifiss/sweepmymail-frontend` from pushes to `main` and version tags.
- Tags images with the branch/tag, a commit SHA, and `latest` on the default branch.
- Uses GitHub's automatically provided `GITHUB_TOKEN`; no registry password needs to be committed.
- Produces image SBOMs and provenance attestations.

Before publishing a production frontend image, add a GitHub Actions repository variable named `NEXT_PUBLIC_BACKEND_URL` with the public HTTPS API origin. This is a public URL, not a secret. If the GHCR packages remain private, configure an image pull secret in the Kubernetes namespace; alternatively make the packages public.

### Kubernetes deployment

The `k8s/base` directory is a Kustomize deployment containing:

- Namespace with Kubernetes Restricted Pod Security enforcement.
- Frontend and backend Deployments and ClusterIP Services.
- NGINX Ingress rules for separate frontend and API hostnames, with TLS.
- Startup, liveness, and readiness probes.
- CPU/memory requests and limits, non-root users, read-only root filesystems, dropped Linux capabilities, seccomp RuntimeDefault, and disabled service-account token mounting.
- Frontend HPA (2–6 replicas) and PodDisruptionBudget.
- ConfigMap for non-sensitive runtime settings; credentials are supplied through a Kubernetes Secret named `mymagicmail-secrets`.

#### Manual configuration you will complete

No credentials, domains, certificates, cluster details, or secret values are committed. Before applying the manifests:

1. Update the example hostnames in `k8s/base/configmap.yaml` and `k8s/base/ingress.yaml`. Set `FRONTEND_URL`, `BETTER_AUTH_URL`, and `AUTH_TRUSTED_ORIGINS` to the real HTTPS origins.
2. Create the `mymagicmail-secrets` Secret in the `mymagicmail` namespace using your cloud secret manager / External Secrets integration or a secure deployment process. It must provide the backend's required credentials, including `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `JWT_SECRET`, and the configured Paddle, AI-provider, and SMTP variables. Do not commit a Secret manifest containing real values.
3. Configure DNS for the frontend and API hosts to point to the cluster ingress controller. Install an NGINX Ingress Controller and configure TLS using cert-manager or a TLS Secret named `mymagicmail-tls`.
4. Set the GitHub Actions variable `NEXT_PUBLIC_BACKEND_URL` to the public API origin and publish the images. If GHCR is private, configure `imagePullSecrets` for the namespace.
5. Ensure the cluster has the Metrics Server installed for the frontend HPA. Confirm the Supabase database is reachable from the cluster and run the existing billing migration once before enabling paid checkout.
6. For the optional GitHub Actions deployment workflow, add a protected GitHub Environment named `production` and configure its `KUBECONFIG` secret with the cluster kubeconfig. Configure GHCR pull access in the cluster if the image packages are private.

Then validate and apply the base manifests manually:

```bash
kubectl kustomize k8s/base
kubectl apply -k k8s/base
kubectl -n mymagicmail get deployments,services,ingress,hpa,pdb
kubectl -n mymagicmail rollout status deployment/mymagicmail-backend
kubectl -n mymagicmail rollout status deployment/mymagicmail-frontend
kubectl -n mymagicmail get pods
```

For image-tag substitution, the production Kustomize overlay is at `k8s/overlays/production`. After configuring the GitHub `production` environment and its `KUBECONFIG` secret, use Actions → Deploy to Kubernetes → Run workflow and provide the immutable `sha-...` tag published by the Container images workflow. This deployment workflow applies the overlay and waits for both rollouts.

#### Important scheduler scaling constraint

The current backend process starts the daily-summary, scheduled-email, and inbox-automation schedulers alongside the HTTP API. To prevent duplicate scheduled work, the Kubernetes backend intentionally runs one replica with a `Recreate` rollout strategy. The frontend can scale independently. Do not increase backend replicas until those schedulers have been extracted into a dedicated worker with distributed locking/leader election.

### Operational notes

- The backend now exposes `GET /health/live` (process liveness) and `GET /health/ready` (PostgreSQL readiness). Readiness returns HTTP 503 when the database is unavailable.
- The API handles SIGTERM/SIGINT by stopping scheduler intervals, draining HTTP connections, and closing the PostgreSQL pool.
- Kubernetes manifests use example domains and image tags deliberately; they must be replaced with your real deployment values.
- Apply database migrations as a controlled release step, not from every container startup.
- For production, pin images to immutable SHA tags (or image digests), enable encryption at rest for Kubernetes Secrets, and use a managed secret store where available.
- Before a release, run `docker compose config --quiet` and `kubectl kustomize k8s/base`; the container workflow performs both checks automatically.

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

