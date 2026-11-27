# 🚀 CodeTrack AI — LeetCode Analytics System

<div align="center">

![CodeTrack AI Banner](public/dashboard.png)

**A real-time LeetCode analytics dashboard that pulls student progress data from a shared Google Spreadsheet and visualizes it with interactive charts, leaderboards, and daily tracking.**

Built for the **Artificial Intelligence and Data Science Department**

[![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-5.x-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![Vite](https://img.shields.io/badge/Vite-7.x-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Chart.js](https://img.shields.io/badge/Chart.js-4.x-FF6384?logo=chartdotjs&logoColor=white)](https://www.chartjs.org/)
[![Google Sheets](https://img.shields.io/badge/Google%20Sheets-API%20v4-34A853?logo=googlesheets&logoColor=white)](https://developers.google.com/sheets/api)

</div>

---

## 📋 Table of Contents

- [About](#-about)
- [How It Works](#-how-it-works)
- [Features](#-features)
- [Tech Stack](#-tech-stack)
- [Prerequisites](#-prerequisites)
- [Project Structure](#-project-structure)
- [Setup & Installation](#-setup--installation)
- [Google Sheets Configuration](#-google-sheets-configuration)
- [Running the Application](#-running-the-application)
- [API Reference](#-api-reference)
- [Screenshots](#-screenshots)
- [Team](#-team)
- [License](#-license)

---

## 📖 About

**CodeTrack AI** is a web-based analytics platform that connects to an **already existing Google Spreadsheet** where student LeetCode data is maintained. It does **not** scrape or crawl LeetCode — instead, it reads from a collaboratively managed spreadsheet that faculty or students update regularly.

The platform provides:
- A **live leaderboard** ranked by problems solved or contest rating
- **Daily tracking** of each student's progress over time
- **Interactive charts** visualizing growth trends and performance
- **Individual student profiles** with detailed stats

---

## ⚙️ How It Works

```
┌──────────────────────┐       Google Sheets API v4       ┌──────────────────────┐
│                      │◄────────────────────────────────►│                      │
│   Google Spreadsheet │   (Service Account Auth, R/O)    │   Express Backend    │
│                      │                                  │   (Port 3000)        │
│  ┌────────────────┐  │                                  │                      │
│  │ Contest-Tracker │  │   Reads student names, register  │  Parses headers,     │
│  │    Sheet        │──┼─► numbers, problems solved,     │  maps columns,       │
│  └────────────────┘  │   and date-column history        │  transforms rows     │
│                      │                                  │  into JSON            │
│  ┌────────────────┐  │                                  │                      │
│  │ Contest-Rating  │──┼─► Reads contest ratings from    │  Merges ratings by   │
│  │    Sheet        │  │   latest WC/BC column           │  student name        │
│  └────────────────┘  │                                  │                      │
│                      │                                  │         │            │
└──────────────────────┘                                  └─────────┼────────────┘
                                                                    │
                                                           JSON /api/data
                                                                    │
                                                          ┌─────────▼────────────┐
                                                          │                      │
                                                          │   Vite Frontend      │
                                                          │   (Port 5173)        │
                                                          │                      │
                                                          │  • Landing Page      │
                                                          │  • Dashboard         │
                                                          │  • Daily Tracking    │
                                                          │  • Chart.js Charts   │
                                                          │                      │
                                                          └──────────────────────┘
```

### Data Flow Step-by-Step

1. **The spreadsheet already exists** — Faculty/students maintain a Google Sheet with LeetCode progress data (problems solved, contest ratings, daily counts).

2. **Backend reads the sheet** — When a user opens the dashboard, the Express server authenticates with a Google Service Account and fetches data from **two sheets** using the Google Sheets API v4:
   - `Contest-Tracker` — Student names, register numbers, total problems solved, and date-wise progress columns
   - `Contest-Rating` — Contest-specific ratings (weekly contests like `wc-480`, biweekly contests like `bc-172`)

3. **Backend transforms the data** — The server dynamically parses the spreadsheet headers, maps columns by keyword matching, transforms each row into a normalized JSON student object, and merges contest ratings from the second sheet.

4. **Frontend renders the dashboard** — The browser fetches the JSON from `/api/data` and renders interactive leaderboards, summary cards, and Chart.js visualizations.

> **Important:** This platform does not modify the spreadsheet. It has **read-only** access. All data entry is done directly in Google Sheets by the team.

---

## ✨ Features

### 🏠 Landing Page
- Animated hero section with parallax scrolling
- Glassmorphism UI with particle effects
- Quick navigation to Dashboard and Daily Tracking

### 📊 Dashboard
- **Summary Cards** — Total students, avg problems solved, avg rating, contest count
- **Leaderboard Table** — Sortable by problems solved or rating, with search and filters
- **Growth Trend Chart** — Line chart showing problem-solving and rating growth over time
- **Contest Performance Chart** — Bar + line chart for contest scores and rating changes
- **Student Profile Modal** — Click any student to see their topic radar, difficulty breakdown, and solving history

### 📈 Advanced Analytics
- Performance growth trend (line chart)
- Topic mastery radar (Arrays, Strings, Trees, Graphs, DP, Greedy, Backtracking)
- Difficulty skill breakdown (Easy / Medium / Hard stacked bar)
- Contest performance analysis
- Coding activity heatmap

### 📅 Daily Tracking
- Per-student daily progress monitoring
- "Yesterday" column showing latest tracked count
- History modal with date-wise breakdown (Easy / Medium / Hard / Total)
- Daily progress calculation (delta between consecutive days)

### 🔄 LeetCode Sync
- Manual sync button to re-fetch data from Google Sheets
- Connection status indicator
- Records count and last sync timestamp

### ⚙️ Settings
- Configurable spreadsheet ID
- Auto-refresh interval
- Display toggles (charts, animations, dark mode)

---

## 🛠 Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| **Runtime** | Node.js | 18+ |
| **Backend** | Express.js | 5.x |
| **Google API** | googleapis (Node SDK) | 170.x |
| **Frontend** | Vanilla JavaScript (ES Modules) | — |
| **Build Tool** | Vite | 7.x |
| **Charts** | Chart.js | 4.x |
| **Styling** | Custom CSS (Glassmorphism + Dark Theme) | — |
| **Fonts** | Google Fonts (Inter, Outfit, Rajdhani) | — |

---

## 📦 Prerequisites

Before you begin, ensure you have:

- [Node.js](https://nodejs.org/) (v18 or higher)
- npm (comes with Node.js)
- A **Google Cloud Project** with the Google Sheets API enabled
- A **Service Account** with credentials (JSON key file)
- Access to the **existing Google Spreadsheet** with student data

---

## 📁 Project Structure

```
leeetcode/
├── server.js              # Express backend — fetches & transforms spreadsheet data
├── config.js              # Client-side configuration (backend URL)
├── package.json           # Dependencies and scripts
├── vite.config.js         # Vite build configuration (multi-page)
├── service-account.json   # Google Service Account credentials (gitignored)
├── .gitignore             # Ignores node_modules, dist, credentials
│
├── index.html             # Landing page
├── dashboard.html         # Dashboard page (leaderboard, charts, analytics)
├── tracking.html          # Daily student tracking page
│
├── src/
│   ├── main.js            # Dashboard & landing page logic (1300+ lines)
│   ├── tracking.js        # Daily tracking page logic
│   ├── style.css          # Global styles (hero, nav, cards, modals)
│   ├── dashboard.css      # Dashboard-specific styles (sidebar, charts, heatmap)
│   ├── counter.js         # Utility (Vite scaffold leftover)
│   └── javascript.svg     # Vite scaffold asset
│
├── public/                # Static assets served by Vite
│   ├── bg.png             # Background image
│   ├── elements.png       # Particle overlay
│   ├── dashboard.png      # Dashboard hologram preview
│   ├── analytics.png      # Analytics preview image
│   ├── college_logo.png   # College logo
│   ├── ds_logo.jpg        # Data Science department logo
│   └── vite.svg           # Vite favicon
│
└── dist/                  # Production build output (gitignored)
```

---

## 🚀 Setup & Installation

### 1. Clone the Repository

```bash
git clone https://github.com/your-username/codetrack-ai.git
cd codetrack-ai
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Add Service Account Credentials

Place your Google Cloud Service Account JSON key file in the project root:

```
leeetcode/
└── service-account.json    ← Place it here
```

> ⚠️ **This file is gitignored for security.** Never commit it to version control.

If you don't have one yet, see [Google Sheets Configuration](#-google-sheets-configuration) below.

### 4. Configure the Spreadsheet ID

Open `server.js` and verify the `SPREADSHEET_ID` matches your Google Sheet:

```javascript
const SPREADSHEET_ID = '1WjgGoBLi5nmLsun-fEKKuI4lIoTMnTdCB_l6ilhIljg';
```

You can find the spreadsheet ID in the sheet's URL:
```
https://docs.google.com/spreadsheets/d/[THIS_IS_THE_ID]/edit
```

---

## 📊 Google Sheets Configuration

### Creating a Service Account

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project (or select an existing one)
3. Enable the **Google Sheets API**:
   - Navigate to **APIs & Services → Library**
   - Search for "Google Sheets API" and enable it
4. Create a **Service Account**:
   - Navigate to **APIs & Services → Credentials**
   - Click **Create Credentials → Service Account**
   - Give it a name and create
5. Generate a **JSON key**:
   - Click on the service account → **Keys** tab
   - **Add Key → Create new key → JSON**
   - Save the downloaded file as `service-account.json` in the project root

### Sharing the Spreadsheet

Share your Google Spreadsheet with the service account email address:

```
mega-leetcode-project@mega-project-leetcode.iam.gserviceaccount.com
```

Grant **Viewer** (read-only) access.

### Expected Spreadsheet Format

The platform reads from an **already existing** spreadsheet. It expects the following structure:

#### Sheet 1: `Contest-Tracker`

| Register-Number | Name | Problems Solved | Contest Rating | 15-Nov | 16-Nov | ... |
|----------------|------|----------------|----------------|--------|--------|-----|
| REG001 | Student A | 145 | 1523 | ... | ... | ... |
| REG002 | Student B | 89 | 1210 | ... | ... | ... |

- **Headers are auto-detected** — columns can be in any order
- The server matches headers by keywords: `register`, `name`, `problems solved`, `contest rating`
- Date columns must follow the `DD-Mon` format (e.g., `15-Nov`, `3-Dec`)

#### Sheet 2: `Contest-Rating`

| Name | wc-480 | wc-481 | bc-172 | wc-482 | ... |
|------|--------|--------|--------|--------|-----|
| Student A | 1400 | 1450 | 1480 | 1523 | |
| Student B | 1100 | 1150 | 1200 | 1210 | |

- Contest columns should be named `wc-XXX` (weekly contest) or `bc-XXX` (biweekly contest)
- The server automatically picks the **latest contest column with data** for each student's rating

---

## ▶️ Running the Application

You need **two terminals** running simultaneously:

### Terminal 1 — Start the Backend Server

```bash
npm run server
```

This starts the Express server on `http://localhost:3000` which proxies data from Google Sheets.

### Terminal 2 — Start the Frontend Dev Server

```bash
npm run dev
```

This starts the Vite development server on `http://localhost:5173`.

### Open in Browser

Navigate to **http://localhost:5173** to see the landing page.

| URL | Page |
|-----|------|
| `http://localhost:5173/` | Landing Page |
| `http://localhost:5173/dashboard.html` | Dashboard |
| `http://localhost:5173/tracking.html` | Daily Tracking |

### Production Build

```bash
npm run build
npm run preview
```

---

## 📡 API Reference

### `GET /api/data`

Returns all student data as a JSON array.

**Base URL:** `http://localhost:3000`

**Response:**

```json
[
  {
    "id": 0,
    "name": "Student Name",
    "registerNumber": "REG001",
    "dept": "General",
    "year": "II",
    "rating": 1523,
    "contests": 0,
    "totalSolved": 145,
    "breakdown": { "easy": 0, "medium": 0, "hard": 0 },
    "dateHistory": {},
    "topicStats": { "Arrays": 0, "Graphs": 0, "DP": 0, "Strings": 0, "Trees": 0 },
    "raw": {}
  }
]
```

**Error Response:**

```json
{ "error": "Authentication not initialized" }
```

---

## 🖼 Screenshots

<div align="center">

| Landing Page | Dashboard |
|:---:|:---:|
| ![Landing](public/bg.png) | ![Dashboard](public/dashboard.png) |

| Analytics | Elements |
|:---:|:---:|
| ![Analytics](public/analytics.png) | ![Elements](public/elements.png) |

</div>

---

## 👨‍💻 Team

| Developer | Role |
|-----------|------|
| **Nithivalavan** | Fullstack Developer |
| **Mohamed Askar** | Fullstack Developer |
| **Navinkumar** | Fullstack Developer |

---

## 📄 License

This project is developed as an academic project for the **AI & Data Science Department**. All rights reserved.

---

<div align="center">

**Made with ❤️ by the AI & Data Science Department**

</div>
