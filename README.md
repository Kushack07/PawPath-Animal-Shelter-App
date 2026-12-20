<div align="center">
  <img src="./frontend/public/pawpath-icon.jpg" alt="PawPath Logo" width="88" height="88" />
  <h1>PawPath — Animal Shelter &amp; Pet Adoption Platform</h1>
  <p>
    Find adoptable pets with clear availability freshness dates, connect with verified shelters and rescues,
    manage adoption inquiries safely, and explore reviewed pet-care guidance.
  </p>
</div>

---

## Overview

PawPath is a full-stack pet adoption and shelter operations platform built with **React 19**, **Vite 8**, **Tailwind CSS v4**, **Express**, and **Firebase** (Firestore, Authentication, and optional Storage). Every public listing surfaces explicit confirmation freshness (`fresh`, `needs confirmation` after 14 days, or `expired/archived` after 30 days) so prospective adopters know how current availability really is.

---

## Screenshots

![PawPath Interface Showcase](./docs/screenshots-collage.png)

> Highlights: **Adoption Directory** (multi-facet filters & location-safe shelter fallback), **Preference Matcher**, **Participating Shelters & Verification States**, **Reviewed Care Guides**, and **About PawPath & Brand Preview**.

---

## Architecture

![PawPath Cloud & Platform Architecture](./docs/architecture.png)

> Vector source: [docs/architecture.svg](./docs/architecture.svg)

### Request & Data Flow

| Step | Flow | Details |
| :---: | :--- | :--- |
| **1** | **Web UI → Vercel Edge CDN → Static Build Output** | The browser loads the React 19 / Vite 8 SPA compiled to `frontend/dist`. Client-side routes use the SPA rewrite in [vercel.json](./vercel.json). |
| **2** | **Web UI → Authentication** | Users sign in with **Google Sign-In** or **Email/Password** via Firebase Authentication. Privileged actions require `email_verified == true`. |
| **3** | **Web UI → Firebase Web SDK** | [frontend/src/firebase.ts](./frontend/src/firebase.ts) initializes the Firebase app, Auth, Firestore (explicit `firestoreDatabaseId`), and optional Storage clients. |
| **4** | **Firebase Web SDK → Cloud Firestore** | Real-time reads/writes across 12 collections enforced by [firestore.rules](./firestore.rules) (public catalog least-privilege, shelter isolation, inquiry PII privacy, state machines, and audit events). |
| **5** | **Firebase Web SDK → Firebase Storage** | Optional persistent pet photo uploads (`pets/{shelterId}/{petId}/*`, JPEG/PNG/WebP, max 2 MB, max 6 photos per pet) secured by [storage.rules](./storage.rules). |
| **6** | **Web UI → Render Express API** | Cross-origin calls via `VITE_API_BASE_URL` to [backend/src/app.ts](./backend/src/app.ts) with strict CORS origin allowlisting, per-IP sliding-window rate limits, and Zod schema validation. |
| **7** | **Render Express API → Resend / SendGrid** | Optional outbound email alerts (`EMAIL_PROVIDER=resend\|sendgrid`). `EMAIL_API_KEY` stays strictly server-side and delivery respects user notification preferences. |
| **8** | **Web UI → Google Maps JS** | Optional HTTP-referrer-restricted interactive map plotting only public-safe shelter addresses or city/postal centroids. Gracefully falls back to a privacy-safe location list when unset or rejected. |

*Rules & dev fallbacks:* [firestore.rules](./firestore.rules), [storage.rules](./storage.rules), and [firebase-blueprint.json](./firebase-blueprint.json) govern database/storage security and schemas separately in Firebase Console. During local development (`npm run dev`), [local.ts](./local.ts) serves the frontend and API together on `http://localhost:3000`, storing temporary photo uploads under `./uploads/` (disabled when `NODE_ENV=production`).

---

## Key Features

### Adopters & Visitors
- **Freshness-Aware Pet Directory** — Filter by species, age, size, location, and compatibility with visible confirmation states (`14` days stale, `30` days archived).
- **Match & Readiness Tools** — Preference-based pet recommendations and an interactive adoption readiness checklist.
- **Comparison & Saving** — Compare pets side-by-side, bookmark favorites (`savedPets`), and manage saved searches (`savedSearches`).
- **Adoption Inquiries** — Submit structured inquiries against published adoptable listings and track status or close active inquiries.
- **Care Guides & Trust Pages** — Browse reviewed educational guides, report outdated/inaccurate/scam listings, and check live integration status.
- **Privacy-Safe Shelter Directory** — Interactive Google Map when configured, or city/postal-code list view without sharing precise user location.

### Shelter Staff Portal
- **Organization & Team Management** — Register shelters and manage staff memberships (`owner`, `manager`, `coordinator`) with scoped permissions.
- **Listing Lifecycle & Photo Uploads** — Draft, publish, edit, and one-click reconfirm pet listings with Firebase Storage uploads (or dev-only local fallback).
- **Bulk CSV Validation & Export** — Preview/validate bulk pet imports and detect duplicates via `/api/csv/validate`; export listings with formula-injection neutralization via `/api/pets/export-csv`.
- **Inquiry Triage & Internal Notes** — Transition inquiries along validated states (`submitted` → `under_review` → `follow_up_needed` → `approved` / `declined` / `closed`) with private staff-only `internalNotes`.

### Admin Portal
- **Verification & Moderation** — Verify or reject shelters, moderate pet listings and care guides, resolve moderation reports, and inspect immutable `/auditEvents`.
- **Sample Data Controls** — Idempotently seed clearly labeled sample records (`isSampleData: true`, `.example` contacts) and safely remove only sample records without touching real data.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend (`frontend/`)** | React 19, Vite 8, Tailwind CSS v4, TypeScript, Lucide React (`Fraunces`, `Plus Jakarta Sans`, `IBM Plex Mono`) |
| **Backend (`backend/src/`)** | Node.js ≥ 22.12, Express 4, Zod 4, `tsx`, `dotenv` |
| **Database, Auth & Storage** | Firebase Cloud Firestore, Firebase Authentication, Firebase Storage (optional) |
| **Security & Validation** | `firestore.rules`, `storage.rules`, `@firebase/eslint-plugin-security-rules`, Zod schemas, magic-byte upload inspection, CSV formula neutralization, sliding-window rate limits |
| **Hosting** | Vercel (Frontend SPA) + Render (Web Service API) |
| **Optional Integrations** | Resend or SendGrid (email alerts), Google Maps JavaScript API (shelter map) |

---

## Project Structure

```text
.
├── backend/
│   ├── src/
│   │   ├── app.ts                    # Express API factory, CORS, rate limiting, routes
│   │   ├── auth.ts                   # Firebase ID token verification (JWKS) & auth middleware
│   │   ├── auth.test.ts              # Unit & HTTP tests for auth verification middleware
│   │   └── index.ts                  # Standalone server entrypoint (Render / port 3001)
│   ├── .env.example                  # Backend environment template
│   ├── package.json
│   └── README.md
├── docs/
│   ├── architecture.png              # Rendered high-res architecture diagram
│   ├── architecture.svg              # Editable vector architecture diagram
│   └── screenshots-collage.png       # UI showcase collage of core app screens
├── frontend/
│   ├── public/                       # Static assets & pawpath-icon.jpg
│   ├── src/
│   │   ├── components/               # Views, portals, modals, Header/Footer, SharedUi
│   │   ├── data/sampleData.ts        # Labeled sample catalog (isSampleData: true)
│   │   ├── utils/                    # api, authHelpers, csv, emailAlerts, freshness, matching, photoStorage, security, seeding + unit tests
│   │   ├── App.tsx                   # App routing, Firebase sync, and state orchestration
│   │   ├── firebase.ts               # Firebase Auth, Firestore, and Storage setup
│   │   └── types.ts                  # Shared TypeScript interfaces
│   ├── .env.example                  # Frontend environment template
│   ├── firebase-applet-config.json   # Firebase web client configuration
│   └── vite.config.ts
├── eslint.config.mjs                 # Security rules ESLint configuration
├── firebase-blueprint.json           # JSON schema for all 12 Firestore collections
├── firestore.rules                   # Firestore security rules (default deny)
├── firestore.rules.test.ts           # Static security-rule invariant checks
├── local.ts                          # Combined local dev server (API + Vite on :3000)
├── package.json                      # Root scripts & frontend/dev dependencies
├── security_spec.md                  # Security invariants & attack-payload test matrix
├── storage.rules                     # Firebase Storage security rules (default deny)
└── vercel.json                       # Vercel build & SPA rewrite configuration
```

---

## Backend API Endpoints

All endpoints live in [backend/src/app.ts](./backend/src/app.ts). Production CORS only permits exact origins configured in `FRONTEND_ORIGIN`.

| Method & Path | Rate Limit | Description |
| :--- | :---: | :--- |
| `GET /api/health` | — | Returns API health, email/maps/storage configuration state, auth note, and freshness thresholds (`staleAfterDays`, `archiveAfterDays`). |
| `POST /api/alerts/send` | 10 / min / IP | Requires verified Firebase ID token (`Authorization: Bearer <token>`). Dispatches opt-in email alerts through Resend or SendGrid using server-side credentials. For `test_alert`, `toEmail` must match the token's verified `email` claim. |
| `POST /api/uploads/photo` | 20 / min / IP | **Dev-only** photo upload to `./uploads/` (validates MIME magic bytes & ≤2 MB size; returns `503` when `NODE_ENV=production`). |
| `GET /api/uploads/:filename` | — | **Dev-only** static serving of uploaded development photos (disabled in production). |
| `POST /api/csv/validate` | 30 / min / IP | Previews and validates up to 100 CSV rows against shelter listing schemas and flags likely duplicates without modifying records. |
| `POST /api/pets/export-csv` | 30 / min / IP | Exports up to 500 pet records as UTF-8 CSV with spreadsheet formula-injection neutralization. |

---

## Firestore Collections

Defined in [firebase-blueprint.json](./firebase-blueprint.json) and protected by [firestore.rules](./firestore.rules):

- `/users/{userId}` — Private user profile, role, privacy, and notification preferences
- `/admins/{userId}` — Administrator lookup documents (managed via Firebase Console / trusted IAM)
- `/shelters/{shelterId}` — Public shelter profiles, service areas, and verification status
- `/shelters/{shelterId}/members/{memberId}` — Active/invited/revoked shelter team memberships
- `/pets/{petId}` — Adoptable pet listings with publication state and freshness timestamps
- `/savedPets/{saveId}` — Deterministic user bookmarks (`{uid}_{petId}`)
- `/savedSearches/{searchId}` — Saved directory filters and alert opt-ins
- `/inquiries/{inquiryId}` — Private adoption inquiries shared between applicant, owning shelter, and admins
- `/inquiries/{inquiryId}/internalNotes/{noteId}` — Staff-only inquiry notes (denied to applicants/visitors)
- `/guides/{guideId}` — Reviewed pet-care educational guides
- `/reports/{reportId}` — User-submitted moderation reports (admin-only reads/resolution)
- `/auditEvents/{eventId}` — Immutable administrative moderation and status audit log

---

## Local Setup & Commands

**Prerequisites:** Node.js **22.12+** (and optionally [Bun](https://bun.sh) for `bun.lock`).

1. **Install root dependencies**
   ```bash
   bun install
   # or with npm:
   npm install --legacy-peer-deps
   ```
2. **Configure environment files**
   ```bash
   cp frontend/.env.example frontend/.env
   cp backend/.env.example backend/.env
   ```
   Verify `frontend/firebase-applet-config.json` points to your Firebase project and Firestore database ID.
3. **Run the combined dev server** (frontend + API on `http://localhost:3000`)
   ```bash
   npm run dev
   ```
   *(Optional)* Run the standalone backend on port `3001`:
   ```bash
   npm --prefix backend ci
   npm --prefix backend run dev
   ```

### Useful Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start combined Vite frontend + Express API server (`local.ts`, port `3000`) |
| `npm run dev:backend` | Start standalone Express API in watch mode (port `3001`) |
| `npm test` | Run unit tests and static Firestore security-rule invariant checks |
| `npx eslint firestore.rules` | Lint Firestore security rules |
| `npm run lint` | TypeScript type check (`tsc --noEmit`) |
| `npm run build` | Build production SPA into `frontend/dist` |
| `npm run preview` | Preview the built frontend locally |

---

## Environment Variables

### Frontend (`frontend/.env`)
| Variable | Purpose |
| :--- | :--- |
| `VITE_API_BASE_URL` | Render API origin without trailing slash (e.g. `https://pawpath-api.onrender.com`). Leave blank for local combined dev server. |
| `VITE_MAPS_API_KEY` | Optional HTTP-referrer-restricted Google Maps Platform key for the public shelter map. |
| `VITE_ENABLE_FIREBASE_STORAGE` | Set `true` after enabling Firebase Storage and deploying `storage.rules`. |

### Backend (`backend/.env`)
| Variable | Default / Notes |
| :--- | :--- |
| `PORT` | `3001` (supplied automatically by Render) |
| `FRONTEND_ORIGIN` | Comma-separated exact browser origins allowed by CORS (e.g. `http://localhost:3000`, `https://your-app.vercel.app`) |
| `EMAIL_PROVIDER` | Optional: `resend` or `sendgrid` |
| `EMAIL_API_KEY` | Optional server-only API key (never expose to browser code) |
| `EMAIL_FROM_ADDRESS` | Optional verified sender address required for outbound emails |
| `FIREBASE_PROJECT_ID` | Firebase project ID used to verify ID tokens on `POST /api/alerts/send` against Google's public JWKS |
| `STORAGE_PROVIDER` | Optional: `firebase` (or `cloud`) reported by `/api/health` |
| `STORAGE_BUCKET` | Optional Firebase/cloud storage bucket name |
| `STALE_LISTING_DAYS` | `14` — days before listings surface `needs confirmation` |
| `ARCHIVE_LISTING_DAYS` | `30` — days before listings are treated as `expired_archived` |

---

## Deployment (Vercel + Render + Firebase)

### 1. Render (Backend Web Service)
- Create a **Web Service** from this repository with **Root Directory** set to `backend`.
- **Build command:** `npm ci`
- **Start command:** `npm start`
- **Health check path:** `/api/health`
- Set `FRONTEND_ORIGIN` to your exact Vercel domain (comma-separate additional approved origins), plus optional email/storage env vars.

### 2. Vercel (Frontend SPA)
- Import the repository root as a **Vite** project.
- **Build command:** `npm run build`
- **Output directory:** `frontend/dist`
- Set `VITE_API_BASE_URL` to your Render service origin (no trailing slash), plus optional `VITE_MAPS_API_KEY` and `VITE_ENABLE_FIREBASE_STORAGE`.
- Add your production Vercel domain to **Firebase Console → Authentication → Authorized domains**.

*(Alternative all-Render setup: deploy a **Static Site** with build command `npm install --legacy-peer-deps && npm run build` and publish directory `frontend/dist`, plus the **Web Service** above.)*

### 3. Firebase Manual Setup Checklist
- **Auth providers:** Google Sign-In works immediately. Enable **Email/Password** in *Authentication → Sign-in method* for email sign-up, login, and password resets.
- **Security rules:** Deploy and review [firestore.rules](./firestore.rules) and [storage.rules](./storage.rules) in Firebase Console. Verify against the Firebase Local Emulator Suite (`firebase emulators:exec`) before opening to untrusted traffic.
- **Admin roles:** Only the configured bootstrap admin email (`ADMIN_BOOTSTRAP_EMAIL` in [frontend/src/firebase.ts](./frontend/src/firebase.ts)) with `email_verified == true` receives initial admin access; add additional admins directly as `/admins/{uid}` documents in Firebase Console.
- **Persistent storage:** Enable Firebase Storage, deploy `storage.rules`, set `STORAGE_PROVIDER=firebase` on Render and `VITE_ENABLE_FIREBASE_STORAGE=true` on Vercel. For shared multi-staff deletions in production, assign `shelterId`/`admin` custom claims via a trusted backend/Cloud Function or enable cross-service `firestore.get()` rules.

> **Security Note:** `POST /api/alerts/send` verifies Firebase ID tokens against Google's public JWKS certificates using `FIREBASE_PROJECT_ID` (no `firebase-admin` service-account JSON required), enforces `email_verified == true`, and restricts `test_alert` delivery to the authenticated user's verified email address. Set `FIREBASE_PROJECT_ID` before enabling live `EMAIL_API_KEY` credentials, and back non-`test_alert` recipient/preference checks with server-side Firestore lookups before automating outbound notifications. See [security_spec.md](./security_spec.md) for the full threat model and attack-payload test matrix.
