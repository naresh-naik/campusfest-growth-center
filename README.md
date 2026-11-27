# CampusFest Growth Center

Built for the RISA Labs Growth APM Assignment — a web dashboard, campaign/task tracker, and Q&A assistant for **CampusFest Bengaluru** (2025 debrief + 2027 plan).

- **Live App:** [campusfest-growth-center-wine.vercel.app](https://campusfest-growth-center-wine.vercel.app)
- **Repo:** [github.com/naresh-naik/campusfest-growth-center](https://github.com/naresh-naik/campusfest-growth-center)

---

## What It Does

1. **Overview & Decision Triage:** Shows whether we hit the attendance goal (`2,050` verified visitors vs `2,200` goal on 20 Apr 2025, `150` short), surfaces grouped campaign alerts right at the top, and lets you switch snapshots (`1 Mar`, `11 Apr`, `20 Apr`).
2. **Campaigns & Data Ledger:** Breaks down spend, verified visitors, ₹/attendee, and show rate per campaign (`C01`–`C05`), with inline editing for budgets/owners/notes and daily ledger adjustments (including negative vendor credits).
3. **2027 Plan & Tasks:** Lets you test what-if scenarios (`Conservative`, `Base`, `Stretch`) against the `2,800/day` venue cap, log observed readings against `S1`–`S5` tripwires, and manage action items on a Kanban board synced to **Supabase Postgres**.
4. **Metrics Q&A:** Connects to **Gemini** (`gemini-3-flash-preview`) or **Groq** (`openai/gpt-oss-120b`) with tool-calling over `engine.js` so every number comes straight from the dataset.

---

## Data, Assumptions & Calculations

- **Data sources:** `data-part1-core.json` (campaigns, people, registrations), `data-part2-history-checkins.json` (door statuses & gate scans), `data-part3-interactions.json` (daily spend & interactions), `seed.json` (initial 2027 bets & tasks), and `engine.js` (shared calculation logic).
- **Verified attendees (North Star):** Distinct external people with at least one `admitted` + `verified` check-in (`2,050` on 20 Apr 2025). Repeat scans across days and internal/staff scans are excluded.
- **Pre-event projection:** Uses observed registrations + 14-day run-rate + confirmed share, multiplied by an editable `assumed_show_rate` (`0.72` default).
- **2027 forecast (`₹3,00,000` budget):** Combines observed 2025 channel conversion rates (`HIST`) with scenario assumptions (`SCEN`), adds Doors-Open no-show/waitlist recovery and Tomorrow Pass lift, subtracts channel overlap, and checks Day-1 load against the `2,800` daily venue cap.

---

## Prioritization (`S1`–`S5`)

Initiatives are ranked by expected visitor volume and ₹/attendee, each with Scale and Stop tripwires:
1. **S1 · Squad Passes** (`₹1,75,000`, Meera Iyer) — Scale `≤ ₹68`, Stop `> ₹85` per identified person.
2. **S3 · Plus-One Ladder** (`₹30,000`, Dev Malhotra) — Scale `k ≥ 0.22`, Stop `< 0.15`.
3. **S2 · Doors-Open Protocol** (`₹15,000`, Dev Malhotra) — Scale `≥ 80%`, Stop `< 65%` D-3 reconfirm.
4. **S5 · Paid Social Retarget** (`₹40,000`, Arjun Verma) — Scale `≤ ₹175`, Stop `> ₹275` forecast ₹/attendee.
5. **S4 · Tomorrow Pass** (`₹10,000`, Nisha Rao) — Scale `≥ 5%`, Stop `< 2%` Day-2 redemptions.

---

## Stack & Setup

- **Stack:** React 19, TypeScript, Vite, Tailwind CSS v4, Supabase Postgres, Vercel Serverless Functions (`/api/gemini`, `/api/groq`).
- **Run locally:**
  ```bash
  npm install
  # Add GEMINI_API_KEY / GROQ_API_KEY and VITE_SUPABASE_* to .env.local
  npm run dev
  ```
- **SQL schema:** Apply `supabase/migrations/20261127000001_init_growth_center.sql` in Supabase.

---

## Known Limitations

- The 2025 dataset is synthetic and does not include fields like college-level attendance (handled via `get_data_dictionary`).
- 2025 engagement differences (email opens/questions) are observational, not causal—which is why `T-003` sets up a 25% randomized holdout in 2027.
- Supabase uses anonymous RLS for a shared demo workspace without per-user login; use **Reset my edits** or JSON export/import if needed.
