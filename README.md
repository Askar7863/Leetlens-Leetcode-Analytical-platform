# Leetlens — Analytical Platform for LeetCode

<div align="center">

<img src="public/leetlens_logo.jpg" alt="Leetlens Logo" width="220" />

**Data-driven coding performance analytics, student intelligence, and AI-powered problem recommendations for technical trainers.**

Built for **Artificial Intelligence and Data Science (AIDS) — 2024–2028 Batch**  
Chennai Institute of Technology

</div>

---

## Overview

**Leetlens** is an enterprise trainer analytics platform that connects directly to a shared Google Spreadsheet (`Contest-Tracker`, `Daily-Updation`, and `Contest-Rating`), normalizes and cross-validates student performance data across all three sheets, visualizes batch and individual metrics, and uses the **Groq AI API** to generate 10 personalized LeetCode problem recommendations that trainers can select and share directly via **WhatsApp**.

---

## Key Features

### 1. Trainer Authentication
- Protected dashboard and API routes using HMAC-SHA256 signed bearer tokens and `scrypt` password hashing.
- Login page featuring official CIT branding, department/batch identity, password visibility toggle, validation, and session persistence.

### 2. Overall Analytics Dashboard
- **10 Live Batch KPIs:** Registered Students, Active Students (7d), Inactive Students, Total Lifetime Solved, Tracked Easy / Medium / Hard Solved, Average Student Rating, Contest Participations, and Students Improving Rating.
- **Problem Solving Analytics:** Difficulty Distribution donut chart, Daily Problem-Solving Trend (`01-Jan` – `28-Jan`), Student Performance Distribution histogram, Top 10 Performing Students, Activity Distribution, and Performance by Difficulty Tier.
- **Contest Analytics:** Contest Participation Trend (`Weekly Contest 479` – `486` & `Biweekly Contest 172`), Batch Rating Progression (`WC-475` – `WC-486`), Rating Distribution histogram, Contest Consistency breakdown, and clickable Top Contest Performers leaderboard.
- **Automated Analytical Insights:** Data-driven batch insights computed strictly from live spreadsheet metrics.
- **Global Filters:** Filter by student search, date range, activity status, solved tier, contest participation, and rating range, with one-click reset.
- **Data Quality Validation:** Cross-sheet handle matching and duplicate detection surfaced as non-blocking notices.

### 3. Individual Student Analytics & AI Analysis
- **Real-Time Student Search:** Autocomplete search by student name or LeetCode handle showing current rating and lifetime solves.
- **Student Profile & Classification:** Transparent rule-based classification (`Strong Performer`, `Consistent Learner`, `Improving`, `Needs Attention`, `Inactive`) separating **Observed Facts** from **Inferred Performance Assessment**.
- **6 Individual Visualizations:** Difficulty distribution, daily activity line chart, chronological contest rating progression, weekly stacked bar trend, student vs. batch average comparison, and per-contest participation table.
- **Explicit AI Intelligence (Groq API):** Triggered **only** when the trainer clicks **Analyse Student with AI**. Generates a structured mentor report and **10 personalized LeetCode problems** calibrated to the student's **total problems solved**, **Easy : Medium : Hard ratio**, and **current contest rating**, each with topic, difficulty, priority, LeetCode URL, and trainer-facing reason.
- **Problem Selection & WhatsApp Workflow:** Select individual problems, `Select All 10`, or `Deselect All`, and click **Suggest Selected Problems via WhatsApp** to open a pre-filled, URL-encoded WhatsApp message (`https://wa.me/...`) ready for trainer review and sending.

---

## Architecture & Project Structure

```
├── index.html                  # Public landing page
├── dashboard.html              # Leetlens Trainer Login, Overview & Student Analytics app
├── vite.config.js              # Multi-page Vite build config
├── server.js                   # Express 5 REST API entry point
├── server/
│   ├── config.js               # Environment config & password hashing
│   ├── auth.js                 # Trainer auth, token signing & requireAuth middleware
│   ├── sheets.js               # Google Sheets API v4 client & in-memory cache
│   ├── normalizer.js           # 3-sheet parser, cross-sheet join, data dictionary & classification
│   ├── analytics.js            # Batch KPIs, contest analytics, insights & student comparisons
│   ├── ai.js                   # Groq API integration & 10-problem JSON schema validator
│   └── whatsapp.js             # Dynamic WhatsApp message & wa.me URL builder
├── src/
│   ├── app.js                  # Auth flow, sidebar navigation & shell state
│   ├── landing.js              # Landing page scroll animations
│   ├── services/api.js         # Authenticated frontend API client
│   ├── charts/chartFactory.js  # Chart.js lifecycle manager & enterprise palette
│   ├── pages/
│   │   ├── overviewPage.js     # Overall dashboard, filters, KPIs, charts & insights
│   │   └── studentPage.js      # Student search, profile, AI workflow & WhatsApp selection
│   └── styles/app.css          # Enterprise SaaS design system
├── public/                     # Static assets (CIT logo, LeetLens logo, banners)
└── .env.example                # Environment variable template
```

---

## Google Sheets Data Sources

The backend reads three sheets (read-only) via a Google Cloud Service Account:

| Sheet | Primary Purpose | Key Fields |
|---|---|---|
| `Contest-Tracker` | Student roster, lifetime solves, contest attendance | `Name`, `Leetcode Id`, `Problems Solved`, `Contest Rating`, `Weekly/Biweekly Contest *` |
| `Daily-Updation` | Daily newly solved problems by difficulty (`01-Jan` – `28-Jan`) | `Name`, `Leetcode-Id`, `<Date>` → `Easy`, `Medium`, `Hard`, `Total` |
| `Contest-Rating` | Chronological contest rating history | `Name`, `Leetcode-ID`, `WC-475` … `WC-486` |

- **Primary Identifier:** Normalized `Leetcode Id` (`trim().toLowerCase()`), with normalized `Name` fallback for minor cross-sheet handle discrepancies.
- **No Metric Inflation:** Daily activity counts from `Daily-Updation` are summed only for tracked-window analytics and never added onto lifetime `Problems Solved`.

---

## Setup & Installation

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/Askar7863/Leetlens-Leetcode-Analytical-platform.git
cd Leetlens-Leetcode-Analytical-platform
npm install
```

### 2. Add Google Service Account Key

Place your Google Cloud Service Account JSON key file in the project root as `service-account.json` (gitignored) and share your Google Spreadsheet (Viewer access) with the service account email.

### 3. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your credentials:

```env
PORT=3000
SPREADSHEET_ID=your_google_spreadsheet_id
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=openai/gpt-oss-120b
WHATSAPP_DEFAULT_NUMBER=917373362186
TRAINER_EMAIL=trainer@cit.net
TRAINER_PASSWORD=trainer123
AUTH_SECRET=change-this-secret-in-production
```

### 4. Run Locally

Start the backend server and Vite dev server in two terminals:

```bash
# Terminal 1 — Express API (http://localhost:3000)
npm run server

# Terminal 2 — Vite Frontend (http://localhost:5173)
npm run dev
```

Open **`http://localhost:5173/dashboard.html`** and sign in with your configured trainer credentials.

### Production Build

```bash
npm run build
npm run preview
```

---

## API Reference

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Server health, Groq & sync status |
| `POST` | `/api/auth/login` | Public | Trainer login; returns bearer token |
| `GET` | `/api/auth/me` | Protected | Validate current session |
| `POST` | `/api/auth/logout` | Protected | End trainer session |
| `POST` | `/api/data/sync` | Protected | Force-refresh all 3 Google Sheets |
| `GET` | `/api/data/dictionary` | Protected | Field mapping & data-quality warnings |
| `GET` | `/api/dashboard/overview` | Protected | Filtered KPIs, problem charts & insights |
| `GET` | `/api/dashboard/contest-analytics` | Protected | Contest trends, ratings & leaderboard |
| `GET` | `/api/students/search?q=` | Protected | Real-time student search |
| `GET` | `/api/students/:studentId/analytics` | Protected | Individual profile, history & batch averages |
| `POST` | `/api/students/:studentId/analyse` | Protected | Explicit Groq AI analysis (10 problems) |
| `POST` | `/api/students/:studentId/whatsapp-message` | Protected | Generate `wa.me` link for selected problems |

---

## Developed By

- **Mohamed Askar S** — 3rd Year AIDS
- **Nithivalavan N** — 3rd Year AIDS
- **Navinkumar J** — 3rd Year AIDS
