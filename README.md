# Arogya-Vahini — Universal Rural Referral & Health Vault

[![React](https://img.shields.io/badge/React-19.0.0-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6.2-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.1-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Express](https://img.shields.io/badge/Express-4.21-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![SQLite](https://img.shields.io/badge/SQLite-FTS5_%2F_WAL-003B57?logo=sqlite&logoColor=white)](https://www.sqlite.org/)

A full-stack digital healthcare referral registry, QR-token health vault, and SQLite FTS5 search engine built to streamline patient transfers between rural Primary Health Centers (PHCs) and specialist hospitals.

---

Project Links:  [Live Website:](https://arogya-vahini.ai.studio/)

## Table of Contents

- [1. Project Introduction](#1-project-introduction)
- [2. Features](#2-features)
- [3. Technology Stack](#3-technology-stack)
- [4. Project Architecture](#4-project-architecture)
- [5. Folder Structure](#5-folder-structure)
- [6. Installation and Setup](#6-installation-and-setup)
- [7. Environment Variables](#7-environment-variables)
- [8. API Documentation](#8-api-documentation)
- [9. Database Design](#9-database-design)
- [10. Screenshots and Demo](#10-screenshots-and-demo)
- [11. Security](#11-security)
- [12. Deployment](#12-deployment)
- [13. Future Enhancements](#13-future-enhancements)
- [14. Contribution Guidelines](#14-contribution-guidelines)
- [15. License and Author](#15-license-and-author)

---

## 1. Project Introduction

### Problem Statement
In rural healthcare networks, patient transfers from Primary Health Centers (PHCs) to district or specialist hospitals frequently rely on handwritten paper slips. Medical histories, prior prescriptions, and diagnostic test summaries are often lost or illegible during transit, delaying specialist triage and causing duplicate diagnostics.

### Project Objectives
- **Digitize Rural Referrals**: Replace paper referral slips with unique, scannable QR referral tokens tied directly to a patient's longitudinal health vault.
- **Enable Instant Clinical Retrieval**: Provide a fast, full-text search engine across patients, referrals, diagnoses, prescriptions, and reports.
- **Track Referral Lifecycle**: Maintain a timestamped status audit trail from initial PHC referral (`pending`) through specialist completion (`completed`).

### Key Highlights
- **SQLite FTS5 Search Engine**: Unified full-text search across 850+ seeded patients, 460+ referrals, and 180+ clinical records with BM25 relevance ranking, prefix matching, and faceted filtering.
- **QR Code Generation & Camera Scanning**: Instant QR token generation (`qrcode.react`) and browser camera scanning (`html5-qrcode`) for specialist intake.
- **Single-Server Full-Stack Runtime**: Express backend serving REST APIs alongside Vite middleware in development and static production assets from `dist/`.
- **Zero-Configuration Local Database**: Automatic SQLite schema initialization, WAL mode, sample dataset seeding, and FTS5 index synchronization on startup.

---

## 2. Features

### Clinician & Care-Coordinator Features (Implemented)
- **Health Vault Dashboard (`/`)**:
  - Live aggregate counts for total patients, pending referrals, and completed referrals.
  - Embedded quick-search bar with live typeahead suggestions.
  - Recent activity feed combining patient registrations and hospital referrals.
- **Full-Text Search Engine (`/search`) & Quick Find (`⌘K` / `/`)**:
  - Unified search across patients, referral tokens, hospitals, diagnoses, prescriptions, and lab reports.
  - Real-time autocomplete suggestions (`/api/search/suggest`) and recent query history stored in `localStorage`.
  - Entity category tabs (`All Records`, `Patients`, `Referrals`, `Clinical Vault`) with live counts.
  - Faceted filters for referral status (`pending` / `completed`), destination hospital, patient gender, and age range.
  - Sorting by relevance (BM25 score), newest, or alphabetical order, plus safe JSX term highlighting and incremental pagination.
- **Patient Registry & Medical Vault (`/patients`, `/patients/new`, `/patients/:id`)**:
  - Register new patients with demographics, phone contact, and village address.
  - Live backend-filtered patient directory by query text and gender.
  - Longitudinal medical record timeline displaying diagnosis, prescriptions, and diagnostic report notes, with modal forms to log new clinical records or initiate referrals.
- **Referral Management & QR Token Lifecycle (`/referrals`, `/referrals/:token`, `/scan`)**:
  - Filter referrals by search query, status, and target hospital.
  - View scannable QR code tokens, copy token IDs to clipboard, or share referral links via the Web Share API (`mailto:` fallback).
  - Transition referrals from `pending` to `completed` with a timestamped `referral_history` timeline and recent medical summary.
  - Look up referral vaults manually by token ID or via live device camera QR scanning.

### Administrative & System Capabilities (Implemented)
- **Automated Database Bootstrapping**: Automatically initializes tables, B-tree indexes, FTS5 virtual tables, and demonstration seed records (`850` patients, `460` referrals, `180` health records) when the database is empty.
- **Incremental FTS5 Index Sync**: Automatically updates `search_fts` whenever new patients, clinical records, or referrals are created or updated.
- **Role-Based Admin Panel**: *Not yet implemented* (all routes currently run in a single open clinician workspace without login or role separation).

### AI Integrations & Third-Party Services
- **`@google/genai` (`^1.29.0`)** is listed in `package.json`, and `GEMINI_API_KEY` is defined in `.env.example` and `vite.config.ts`. **However, no Gemini AI endpoints or features are currently implemented in the codebase.**
- **Offline Synchronization**: Mentioned in `metadata.json` as part of the broader product vision, **but offline queue / service-worker sync is not yet implemented** in the current source code.

---

## 3. Technology Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend** | React `19.0.0`, TypeScript `~5.8.2`, React Router DOM `7.13.1`, Tailwind CSS `4.1.14` (`@tailwindcss/vite`), Lucide React `0.546.0`, `date-fns` `4.1.0`, `qrcode.react` `4.2.0`, `html5-qrcode` `2.3.8` |
| **Backend** | Node.js, Express `4.21.2`, `tsx` `4.21.0`, `uuid` `13.0.0`, `dotenv` `17.2.3` |
| **Database** | SQLite via `better-sqlite3` `12.4.1` (WAL journal mode + FTS5 full-text search extension) |
| **Auth & Authorization** | *Not yet implemented* (open REST API in current version) |
| **APIs & Integrations** | Internal REST API (`/api/*`), Browser `MediaDevices` Camera API (via `html5-qrcode`), Browser Web Share API (`navigator.share`) |
| **Build & Tooling** | Vite `6.2.0`, `@vitejs/plugin-react` `5.0.4`, Autoprefixer `10.4.21`, TypeScript `tsc --noEmit` |
| **Installed / Unused** | `@google/genai` `1.29.0`, `motion` `12.23.24`, `clsx`, `tailwind-merge` (present in `package.json`, reserved for future enhancements) |

---

## 4. Project Architecture

Arogya-Vahini uses a unified single-origin Node.js/Express server (`server.ts`) listening on port `3000`. In development, Express mounts Vite's middleware server for TypeScript/React compilation; in production, Express serves the prebuilt static bundle from `dist/` and handles SPA fallback routing. All persistence and full-text search run synchronously against a local SQLite database (`arogya_vahini.db`).

```mermaid
flowchart LR
    subgraph Client["React 19 SPA (Browser)"]
        UI["Pages: Dashboard, SearchPage, Patients, Referrals, ScanToken"]
        Cmd["CommandSearch (Cmd/Ctrl+K) & HighlightText"]
        QR["QRCodeSVG & Html5QrcodeScanner (Camera)"]
        APIClient["src/api.ts (Fetch Client)"]
        UI --> APIClient
        Cmd --> APIClient
        UI --> QR
    end

    subgraph Server["Express Server (server.ts :3000)"]
        ViteMW["Vite Middleware (dev) / Static dist (prod)"]
        RestAPI["REST Endpoints (/api/patients, /api/referrals, /api/records, /api/stats)"]
        SearchEngine["Search Engine (/api/search, /api/search/suggest)"]
        Sync["FTS5 Index Sync & Startup Seeder"]
        RestAPI --> Sync
    end

    subgraph Database["SQLite (arogya_vahini.db · WAL)"]
        Tables["Relational Tables: patients, health_records, referrals, referral_history"]
        FTS["FTS5 Virtual Table: search_fts (BM25 + unicode61)"]
    end

    APIClient -->|HTTP JSON| RestAPI
    APIClient -->|HTTP JSON| SearchEngine
    RestAPI --> Tables
    Sync --> FTS
    SearchEngine --> FTS
    SearchEngine --> Tables
```

---

## 5. Folder Structure

```text
.
├── .env.example                 # Environment variable template
├── .gitignore                   # Git exclusions (node_modules, dist, .env*, local DB, .vercel)
├── .vscode/                     # One-click VS Code debug launch, tasks, settings & extensions
│   ├── extensions.json
│   ├── launch.json
│   ├── settings.json
│   └── tasks.json
├── api/
│   └── index.ts                 # Vercel Serverless Function entry point (/api/*)
├── server/
│   └── app.ts                   # Shared Express API, SQLite WAL/FTS5 setup & seed data
├── server.ts                    # Local Node/Vite dev & production server entry point (:3000)
├── vercel.json                  # Vercel build & SPA/API rewrite configuration
├── index.html                   # HTML entry point with SEO/OpenGraph metadata
├── metadata.json                # App metadata and camera permission declaration
├── package.json                 # Dependencies and npm scripts
├── tsconfig.json                # TypeScript compiler configuration
├── vite.config.ts               # Vite + Tailwind CSS v4 configuration
├── arogya_vahini.db             # Auto-generated SQLite database (created on first run)
└── src/
    ├── main.tsx                 # React root mount point
    ├── index.css                # Tailwind v4 import and typography theme variables
    ├── types.ts                 # Shared TypeScript interfaces for entities and search
    ├── api.ts                   # Typed fetch wrapper for all /api/* endpoints
    ├── App.tsx                  # Router, Navbar, Dashboard, Registry, Referral & Scanner views
    ├── components/
    │   ├── CommandSearch.tsx    # Global Cmd/Ctrl+K and '/' quick-search modal
    │   └── HighlightText.tsx    # Safe JSX search term highlighter (no raw HTML injection)
    └── pages/
        └── SearchPage.tsx       # Dedicated faceted search engine page (/search)
```

---

## 6. Installation and Setup

### Prerequisites
- **Node.js**: v20.x or v22.x LTS recommended (`better-sqlite3` native bindings require a supported Node.js LTS release).
- **npm**: v10+ (bundled with Node.js).
- **Git**: Installed and available in your terminal.
- *(Windows only)*: If prebuilt `better-sqlite3` binaries are unavailable for your Node version, install Windows Build Tools / Visual Studio C++ Build Tools. Using Node.js v22 LTS avoids source compilation in most setups.

### Step 1: Clone the Repository
```powershell
git clone <GITHUB_REPO_URL>
cd arogya-vahini
```
> **Note:** Replace `<GITHUB_REPO_URL>` with your repository URL once published.

### Step 2: Install Dependencies
```powershell
npm install
```

### Step 3: Configure Environment Variables
On **Windows (PowerShell)**:
```powershell
Copy-Item .env.example .env
```
On **Windows (Command Prompt / CMD)**:
```cmd
copy .env.example .env
```
On **macOS / Linux**:
```bash
cp .env.example .env
```

### Step 4: Database Configuration
No manual database installation or migration command is required. On first launch, `server.ts` automatically creates `arogya_vahini.db` in the project root, enables SQLite WAL mode, initializes all tables and FTS5 virtual tables, and seeds sample records if fewer than 10 patients exist.

### Step 5: Run in VS Code (One-Click `F5`) or Terminal

**Option A — VS Code One-Click Launch:**
1. Open the repository folder in **Visual Studio Code**.
2. Install recommended extensions when prompted (Tailwind CSS IntelliSense, ESLint, SQLite Viewer).
3. Press **`F5`** (or open **Run and Debug** → **Run Full-Stack App (Dev Server)**). VS Code will start `npm run dev` and automatically open `http://localhost:3000` in your browser.
4. You can also run **Terminal → Run Build Task** (`Ctrl+Shift+B`) to start the dev server, or run **Build Production Bundle** / **Type Check (tsc)** from **Terminal → Run Task**.

**Option B — Terminal:**
```powershell
npm run dev
```
Open your browser and navigate to `http://localhost:3000`.

### Step 6: Type-Check and Production Build
```powershell
npm run lint
npm run build
npm start
```
> `npm start` runs `tsx server.ts --prod` cross-platform on Windows (PowerShell/CMD), macOS, and Linux.

---

## 7. Environment Variables

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `PORT` | No | Local Express + Vite server port (defaults to `3000`). |
| `DATABASE_PATH` | No | Optional SQLite file path override. Defaults to `./arogya_vahini.db` locally and `/tmp/arogya_vahini.db` on Vercel. |
| `GEMINI_API_KEY` | No *(reserved)* | Placeholder for Google Gemini API integration. Injected into `process.env.GEMINI_API_KEY` via `vite.config.ts`; not currently consumed by active features. |
| `APP_URL` | No | Optional hosted application base URL (injected by cloud hosting environments such as Cloud Run / AI Studio). |
| `NODE_ENV` | Production only | Set to `production` to serve static assets from `dist/` instead of Vite dev middleware (also triggered by `--prod`). |
| `DISABLE_HMR` | Optional | Set to `true` in `vite.config.ts` environments where Vite HMR should be disabled. |

### `.env.example` Template
```env
# GEMINI_API_KEY: Required for Gemini AI API calls.
# AI Studio automatically injects this at runtime from user secrets.
# Users configure this via the Secrets panel in the AI Studio UI.
GEMINI_API_KEY="MY_GEMINI_API_KEY"

# APP_URL: The URL where this applet is hosted.
# AI Studio automatically injects this at runtime with the Cloud Run service URL.
# Used for self-referential links, OAuth callbacks, and API endpoints.
APP_URL="MY_APP_URL"

# PORT: Local Express + Vite server port (defaults to 3000)
PORT=3000

# DATABASE_PATH: Optional SQLite file path override (defaults to ./arogya_vahini.db locally, /tmp/arogya_vahini.db on Vercel)
# DATABASE_PATH="./arogya_vahini.db"
```

---

## 8. API Documentation

> **Authentication Note:** Authentication is **not yet implemented**. All endpoints below are currently open without Bearer tokens or session cookies.

| Method | Endpoint | Description | Auth |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/stats` | Returns total patient, pending referral, completed referral, and record counts plus the 5 most recent events. | None |
| `GET` | `/api/search` | Full-text FTS5 search with BM25 ranking, facets, and filters (`q`, `type`, `status`, `gender`, `hospital`, `ageMin`, `ageMax`, `sort`, `limit`, `offset`). | None |
| `GET` | `/api/search/suggest` | Returns up to 8 instant typeahead suggestions across patients, referrals, clinical records, or top hospitals (`?q=`). | None |
| `GET` | `/api/patients` | Lists patients ordered by newest first. Supports optional `?q=` and `?gender=` filters. | None |
| `POST` | `/api/patients` | Creates a new patient record and indexes it in `search_fts`. | None |
| `GET` | `/api/patients/:id/records` | Lists all clinical health records for a specific patient. | None |
| `POST` | `/api/records` | Adds a new clinical record for a patient and indexes it in `search_fts`. | None |
| `GET` | `/api/referrals` | Lists referrals joined with patient names. Supports optional `?q=`, `?status=`, and `?hospital=` filters. | None |
| `POST` | `/api/referrals` | Generates a new referral with a UUID QR token, logs initial `pending` history, and indexes it in `search_fts`. | None |
| `GET` | `/api/referrals/:token` | Fetches a referral by QR token alongside the patient's last 5 medical records and full status history. | None |
| `PATCH` | `/api/referrals/:token/status` | Updates referral status (`pending` or `completed`), appends a `referral_history` entry, and refreshes the FTS5 index. | None |

### Example Requests

**Search across all health vault entities:**
```bash
curl "http://localhost:3000/api/search?q=Diabetes&type=all&sort=relevance&limit=25"
```

**Register a new patient:**
```bash
curl -X POST http://localhost:3000/api/patients \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Kavita R.",
    "age": 34,
    "gender": "Female",
    "contact": "9876512345",
    "address": "14 Temple Road, Village 5"
  }'
```

**Create a referral token:**
```bash
curl -X POST http://localhost:3000/api/referrals \
  -H "Content-Type: application/json" \
  -d '{
    "patient_id": "<PATIENT_UUID>",
    "from_hospital": "Rural PHC Center",
    "to_hospital": "District General",
    "reason": "Cardiology specialist evaluation"
  }'
```

**Mark a referral as completed:**
```bash
curl -X PATCH http://localhost:3000/api/referrals/<REFERRAL_TOKEN>/status \
  -H "Content-Type: application/json" \
  -d '{"status": "completed"}'
```

---

## 9. Database Design

Arogya-Vahini uses SQLite (`arogya_vahini.db`) in **WAL (Write-Ahead Logging)** mode with four relational tables and one FTS5 virtual search table.

### Entity Relationship Diagram

```mermaid
erDiagram
    PATIENTS ||--o{ HEALTH_RECORDS : "has"
    PATIENTS ||--o{ REFERRALS : "referred_via"
    REFERRALS ||--o{ REFERRAL_HISTORY : "tracks"

    PATIENTS {
        TEXT id PK
        TEXT name
        INTEGER age
        TEXT gender
        TEXT contact
        TEXT address
        DATETIME created_at
    }

    HEALTH_RECORDS {
        TEXT id PK
        TEXT patient_id FK
        TEXT doctor_id
        TEXT diagnosis
        TEXT prescription
        TEXT reports
        DATETIME created_at
    }

    REFERRALS {
        TEXT id PK
        TEXT patient_id FK
        TEXT from_hospital
        TEXT to_hospital
        TEXT reason
        TEXT status
        TEXT token UK
        DATETIME created_at
    }

    REFERRAL_HISTORY {
        TEXT id PK
        TEXT referral_id FK
        TEXT status
        DATETIME created_at
    }
```

### Tables & Search Index Summary
- **`patients`**: Core patient registry indexed by `created_at` and `gender`.
- **`health_records`**: Longitudinal clinical diagnoses, prescriptions, and diagnostic report notes linked to `patients(id)`.
- **`referrals`**: Inter-hospital transfer records with a unique UUID `token` used as the QR code payload and status (`pending` or `completed`).
- **`referral_history`**: Immutable audit log capturing every status transition timestamp for a referral.
- **`search_fts` (SQLite FTS5)**: Virtual table using the `unicode61 remove_diacritics 2` tokenizer across `title`, `body`, and `keywords`, queried with weighted `bm25(search_fts, 10.0, 3.0, 5.0)` relevance scoring.

---

## 10. Screenshots and Demo

- **Live Preview URL**: [https://ais-pre-rgv6lenyrkssaghihn3blk-398841184659.asia-east1.run.app](https://ais-pre-rgv6lenyrkssaghihn3blk-398841184659.asia-east1.run.app)
- **GitHub Repository**: `[Add your GitHub repository URL here]`

### Application Screenshots *(Placeholders)*
| View | Placeholder Path | Description |
| :--- | :--- | :--- |
| Health Vault Dashboard | `docs/screenshots/dashboard.png` | Overview metrics, quick search bar, and recent activity feed |
| Search Engine (`/search`) | `docs/screenshots/search-engine.png` | Faceted filters, category tabs, and highlighted BM25 results |
| Quick Find Modal (`⌘K`) | `docs/screenshots/command-search.png` | Global keyboard-driven typeahead overlay |
| Referral QR Token (`/referrals/:token`) | `docs/screenshots/referral-qr.png` | QR code card, status history timeline, and medical summary |
| Camera QR Scanner (`/scan`) | `docs/screenshots/qr-scanner.png` | Live camera scanner and manual token lookup |

### Video Demonstration
- **Demo Video**: `[Add Loom / YouTube walkthrough link showing patient registration, QR referral generation, and FTS5 search]`

---

## 11. Security

### Implemented Safeguards
- **Parameterized SQL Queries**: Every query across `server.ts` uses `better-sqlite3` prepared statements with `?` placeholders—no raw string interpolation of user input into SQL statements.
- **FTS5 Query Sanitization**: User queries passed to `search_fts MATCH ?` strip FTS5 operators (`"`, `*`, `(`, `)`, `:`, `^`, `-`, `+`, etc.) and wrap individual tokens cleanly before binding.
- **XSS-Safe Rendering**: Search term highlights are rendered via safe JSX text splitting in `src/components/HighlightText.tsx` without `dangerouslySetInnerHTML` or `innerHTML`.
- **Server-Side Input Validation**: `POST /api/patients`, `POST /api/records`, `POST /api/referrals`, and `PATCH /api/referrals/:token/status` validate required fields and enforce allowed status values (`pending` | `completed`), while numeric pagination and age filters are clamped.
- **Secret Hygiene**: `.gitignore` excludes `.env*` files while keeping `.env.example` tracked.

### Not Yet Implemented (Recommended Before Production Clinical Use)
- **Authentication & Authorization**: User login, session tokens, password hashing (`scrypt` / `bcrypt`), and Role-Based Access Control (PHC staff vs. Specialist Doctors vs. Admins) are not yet implemented.
- **Rate Limiting & Audit Logging**: API rate limiting and authenticated clinician audit trails should be added before deploying with real Protected Health Information (PHI).

---

## 12. Deployment

### Option A — Deploy to Vercel (Recommended)
This repository is preconfigured for Vercel via `vercel.json` and `api/index.ts`:
- Static React assets are built to `dist/` using `npm run build`.
- All `/api/*` requests are routed to the Express serverless function at `api/index.ts`.
- All client routes (`/search`, `/patients`, `/referrals/:token`, `/scan`) rewrite cleanly to `/index.html`.
- SQLite automatically writes to `/tmp/arogya_vahini.db` on Vercel and seeds demo records on cold start.

**Deploy via Vercel CLI:**
```powershell
npm i -g vercel
vercel
vercel --prod
```

**Deploy via GitHub + Vercel Dashboard:**
1. Push your repository to GitHub.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository.
3. Keep the default detected settings (`vercel.json` automatically configures `npm run build` and `dist`).
4. Click **Deploy**.

> **Persistence Note for Vercel:** Because serverless `/tmp` storage is ephemeral across cold starts, new records created on Vercel reset when a serverless container recycles. For permanent multi-instance cloud persistence, connect a hosted database (e.g., PostgreSQL / Cloud SQL / Turso) or deploy `server.ts` on a persistent container host.

### Option B — Deploy Full-Stack Node Server (Cloud Run / Render / Railway / VPS)
1. **Build the frontend bundle**:
   ```bash
   npm run build
   ```
2. **Start the production Express server**:
   ```bash
   npm start
   ```
3. **Database Hosting Note**: Attach a persistent volume at the working directory (or set `DATABASE_PATH`) so `arogya_vahini.db` persists across restarts. Expose port `3000` (or set `PORT`).

---

## 13. Future Enhancements

The following capabilities are **not yet implemented** and represent the planned roadmap:

- **Authentication & Role-Based Access Control (RBAC)**: Clinician sign-in, password hashing, and distinct permissions for PHC health workers, specialist doctors, and administrators.
- **Offline-First Synchronization**: Service worker caching + IndexedDB/local mutation queue for rural clinics operating with intermittent connectivity (currently only noted in `metadata.json`).
- **Gemini AI Clinical Summarization**: Leverage the installed `@google/genai` package and `GEMINI_API_KEY` to generate structured referral triage summaries from longitudinal health records.
- **Automated Test Suite**: Add Vitest / Supertest integration tests for the FTS5 search engine and referral lifecycle endpoints.
- **Managed Database Adapter**: Support PostgreSQL full-text search (`tsvector`) alongside SQLite for multi-instance horizontal scaling.

---

## 14. Contribution Guidelines

Contributions are welcome! Follow these steps to submit a change:

1. **Fork the repository** and clone your fork locally.
2. **Create a feature branch** from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
3. **Make your changes** and verify TypeScript compilation and the Vite build:
   ```bash
   npm run lint
   npm run build
   ```
4. **Commit your changes** with clear, descriptive commit messages:
   ```bash
   git commit -m "feat: describe your change"
   ```
5. **Push your branch** and open a **Pull Request** describing the problem solved, changes made, and verification steps.

---

## 15. License and Author

### License
- **License**: `[ MIT LICENSE file ]`

### Author
- **Email**: `prajwalkhot39@gmail.com`
- **GitHub**: `https://github.com/prajwalkho`
- **LinkedIn**: `www.linkedin.com/in/prajwal-p-khot`
