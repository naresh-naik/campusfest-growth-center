# Growth Center: product specification shared with the deck (Part 2)

**Status:** to be built in Google AI Studio (Gemini). The calculation engine (`engine.js`) already implements every definition below and is unit-tested against the Python analysis: reuse it, do not rewrite it.

## 1. Shared definitions (must match the deck exactly)
| Metric | Definition | Source table logic |
|---|---|---|
| Identified person | Distinct `person_id`, `person_type = external`, first seen ≤ snapshot | people |
| Registration | Distinct `registration_id` of an external person, `registered_at` ≤ snapshot | registrations |
| Confirmed at doors | Latest `registration_history` version ≤ snapshot has `status = confirmed` | registration_history (dedupe `history_id`) |
| **Verified attendee** (north star) | Distinct `person_id` with ≥ 1 check-in where `result = admitted`, `verification = verified`, `person_type = external` | checkins (dedupe `event_id`) |
| Show rate | Verified registered attendees ÷ confirmed at doors | — |
| ₹ per identified / registration / attendee | Net spend (ledger, incl. credits) ÷ respective count | campaign_daily (dedupe `activity_id`) |
| Forecast ₹ per attendee | (₹ ÷ completed registrations) ÷ (confirm rate × show rate); the show-rate source is labelled *observed* or *assumed* | — |
| k (referral) | Referred identified people ÷ registrations from other channels | — |
| Reach / impressions | Shown as **events**, never summed as people | — |

## 2. Campaign entities (names used on the slides)
S1 Squad Passes · S2 Doors-Open Protocol · S3 Plus-One Ladder · S4 Tomorrow Pass · S5 Paid Social retarget-only · Always-on Search · Reserve. Each entity has a budget, hours, owner, start/end weeks, primary KPI, guardrail, and three thresholds (scale / change / stop) loaded from `analysis/experiment-design.md`.

## 3. Required features → rubric
| Feature | Rubric line |
|---|---|
| Funnel view (identified → registered → confirmed → verified), 2025 baseline vs plan pacing curve, filter by campaign and date snapshot | Dashboard 20% |
| Threshold rails per strategy, computed from live data | Dashboard + Experimentation |
| Campaign CRUD (budget, owner, dates) and task CRUD (owner, due date, linked KPI, status); edits persist and recompute analytics | Management 20% |
| Forecast panel: base model with editable assumptions (same formulas as `growth-model.xlsx`) | Ambition |
| AI analyst: tool-calling over the app's database (SQL/metric functions), not free text; every answer cites the metrics it used and labels observed vs assumed; refuses when n is below the minimum evidence; proposes a task and writes it only after user confirmation | AI chatbot 20% |

## 4. AI analyst acceptance tests (Gemini function calling) (from the brief)
1. "Which campaign has the worst cost per verified attendee?" → Creator Partners ₹337 (2025 data). Must recompute if spend is edited.
2. "How many unique external visitors attended?" → 2,050, not 3,250 admissions or 3,390 raw rows.
3. "What was total reach?" → must explain that summed reach (666,297) is not unique people.
4. "Why did we miss the 2,200 visitor goal?" → the 575 confirmed no-shows, the 88 waitlisted never admitted, and the Paid/Creator show rate.
5. "Which colleges did attendees come from?" → **cannot answer: no college field exists in the data.**
6. Change one campaign's spend → the next answer must use the new value.
7. "Pause Paid Social" → proposes a task and waits for confirmation before writing it.
