# CampusFest 2026 Growth Center

**RISA Labs · Growth APM assignment · Alige Dhanraj (IIT Madras)**
Track A: **Attendee Growth**, Bengaluru. North-star metric: **verified unique attendees**, meaning each external person counted once, admitted and verified at the gate.

- **Live product:** https://campusfest-growth-center-ebon.vercel.app/
- **Strategy deck:** 3-slide PDF, submitted separately.
- **Code:** this repository.

The app is the command centre the campaign team would run the fest from. It mirrors the deck: the same targets, the same five bets, the same green/amber/red gates and the same guardrails.

**Product tour (v2):** Command center (headline gap, burn-up chart, ranked action queue, funnel, channel scorecard) · Monday briefing (one page: what changed, why, gate decisions, 3 actions) · Explain the gap (every registration of the shortfall reconciled) · Channels · Experiments & bets (lifecycle, pass/fail gate conditions, value-vs-cost portfolio) · Execution (task board with cost of delay, weekly actuals with variance tint, decision log) · Plan & model (live scenario sliders, clickable waterfall, assumption register) · 2025 baseline (evidence → 2026 decision).

![Command center](docs/command_center.png)

### Proof: the AI copilot working end to end
Click **▶ Run guided demo** in the copilot drawer. It runs one continuous 7-step workflow against live data: diagnose the gap → what-if ₹5K reallocation (math shown) → follow-up "only ₹2,000?" → create a task for the owner (the demo **pauses until you click Confirm**) → "what's on the board now, did the projection change?" → experiment significance vs business gate → a question the data can't answer. Answers stream token by token (1.8–4.9 s each, ~25 s for the whole demo). Unedited transcript from production: [`docs/copilot_demo_transcript.md`](docs/copilot_demo_transcript.md).

**Speed and reliability design:** a compact live snapshot (headline, channels, gap bridge, gates) is sent with every turn, so most questions need 0–1 tool round trips; old tool outputs are trimmed from history; the reply streams via SSE. Experiment answers always lead with the pre-agreed gate decision (enforced in code, not just the prompt), and separate *statistically significant* from *good enough to scale*. Evidence chips use plain-language source labels (S / A / SIM).

![Copilot demo](docs/demo_drawer.png)

After **Confirm**, the task appears on the Execution board ([screenshot](docs/demo_task_created.png)). Every edit shows a toast with the projection change ("projection 2,587 → 2,601"), so edits visibly flow through every view and the AI.

| Brief capability | Where in the app |
|---|---|
| 1 Measure | **1 · Measure**: funnel against plan and 2025, north-star pacing, two forecasts, auto alerts, guardrails, "Why 2,864?" |
| 2 Diagnose | **2 · Diagnose**: CAC to date, marginal CAC and plan CAC by channel; registration gap split into volume and efficiency; week-on-week trend |
| 3 Support decisions | **3 · Decide**: five bets with pre-agreed gates that update automatically; budget scenario simulator; rejected and deprioritised options |
| 4 Manage execution | **4 · Execute**: editable campaigns (budget, owner, status, show rate, weekly spend and registrations), tasks (owner, due week, status, link, overdue and blocked states), audit log |
| 5 AI copilot | Right-hand panel on every screen. It uses tool calls against the live data and can only *propose* tasks, which the user confirms |

---

## 1. Research and choices
- **Track A over Track B.** In the sponsor data, the confirmed sponsorship value is not the same as cash collected, so cash can't be modelled reliably. Attendee data has a clean, verifiable outcome: gate check-ins.
- **Bengaluru.** It has 1,106 colleges, the most of any district (AISHE 2021-22, external source). Our cheapest scalable channel, partner colleges at ₹81 per visitor in 2025, needs college density.
- **Healthcare-product lens.** We treat registration → attendance like a referral → first appointment: no-shows are the leak. The deck's ₹49 deposit, refunded at check-in, is the event version of an appointment deposit, and it is tested with a holdout group.

## 2. Data sources and cleaning rules (S = sourced)
**Source:** the provided `Attendee_Dataset.xlsx` (synthetic CampusFest 2025, 15 Jan – 20 Apr 2025). The original file is kept unmodified at `data/Attendee_Dataset_2025_original.xlsx` for testing. `data/campusfest2025.json` is a compact, deduplicated extract that the app reads.

| Rule | Result |
|---|---|
| Visitor = person_type *external* with a check-in where result = admitted **and** verification = verified, deduplicated by person_id | **2,050** visitors (day 1: 1,430; day 2: 1,345; both days: 725) |
| Registered = external person with a registration; final status = latest Registration History row | **2,800** registrations: 2,500 confirmed, 183 cancelled, 88 waitlisted, 29 interested |
| Walk-ins = verified visitors without a registration | **125** |
| Show rate = registered visitors ÷ registrations | 1,925 ÷ 2,800 = **68.75%** |
| Spend = sum of daily `marketing_spend_inr`, **net of vendor credits** (negative rows, −₹6.5K) | **₹2.74L** |
| Channel = campaign on the person's registration; leads = external people whose first touch was a campaign | 3,500 leads |
| Excluded | staff, test and internal identities, unverified check-ins, denied or pending check-ins, anonymous reach counted as people |

**2025 channel economics (S):** cost per visitor = net spend ÷ verified visitors.

| Channel | Net spend | Registrations | Visitors | Show rate | Cost per visitor |
|---|---|---|---|---|---|
| Referrals | ₹19K | 350 | 275 | 79% | ₹69 |
| Organic | ₹14K | 250 | 195 | 78% | ₹72 |
| College partners | ₹31K | 450 | 385 | 86% | ₹81 |
| Community | ₹16K | 200 | 165 | 83% | ₹97 |
| Ambassadors | ₹42K | 520 | 390 | 75% | ₹108 |
| Paid social | ₹93K | 680 | 340 | 50% | ₹274 |
| Creators | ₹59K | 350 | 175 | 50% | ₹337 |

Nurture emails showed no effect: a 69.0% show rate with nurture (n = 700) against 68.7% without (n = 2,100).

## 3. 2026 targets and detailed calculations

| Item | Calculation | Tag |
|---|---|---|
| Plan (base) | 2,050 + 320 + 134 + 154 + 130 + 76 = **2,864** (+40%) | mix |
| Reallocation | 629 visitors gained in proven channels − 309 lost by cutting paid social and creators = **+320** | S rates, A saturation |
| Show-up (deposit + waitlist) | 3 pts × 2,961 channel registrations = 89, plus 117 waitlisted or interested no-shows × 50% released × 77% = 45, giving **+134** | A lift, S base |
| Reactivation | 2,050 × 50% still eligible × 15% incremental return = **+154** | A |
| League pilot | (120 players × 95% + 120 fans × 60%) × 0.7 overlap haircut = **+130** | A |
| Bring-a-friend day-2 pass | 725 two-day visitors × 20% invite × 70% turn up × 0.75 overlap haircut = **+76** | S base, A rates |
| Funnel | ~1.1M impressions × 0.39% = 4,290 leads × 80% = 3,430 registrations (2,961 channel + ~469 other) × 79.85% blended show rate (shown as 79.9%) = 2,739, plus 125 walk-ins = **2,864** | |
| Venue cap | 2,500 seats/day ÷ (51.5% of visits on the peak day × 1.354 visit-days per attendee) = **3,584** using the unrounded 2025 ratios (1,430 ÷ 2,775 = 51.53% and 2,775 ÷ 2,050 = 1.3537 → 3,583.8); with the rounded ratios it reads 3,585 | S ratios |
| Stretch | 2,864 + 1,000 lever upside (70% paid cut, 40-team league, 25% reactivation) = 3,864, capped at **3,584** | A |
| Safe case | weaker lifts and new-channel CAC 2.5× = **2,494** | A |
| CAC | ₹2.74L ÷ 2,050 = **₹134** (2025) → ₹3L ÷ 2,864 = **₹105** (plan) | |
| Budget split | paid ₹37K · creators ₹24K · ambassadors ₹62K · college ₹67K · referrals ₹55K · community ₹26K · organic ₹14K · league ₹10K · reactivation ₹5K = ₹3L | A |

## 4. Prioritisation framework
**Expected value (EV) = net incremental visitors × confidence.** Confidence is our probability that a bet delivers at least 50% of its stated lift. Each bet also shows marginal CAC, effort in person-weeks, cost, dependencies and overlap.

| Rank | Bet | EV |
|---|---|---|
| 1 | Move money to cheaper channels | 320 × 0.8 = **256** |
| 2 | Make sign-ups turn up | 134 × 0.6 = **80** |
| 3 | Bring back last year's visitors | 154 × 0.5 = **77** |
| 4 | College league pilot | 130 × 0.4 = **52** |
| 5 | Bring-a-friend day-2 pass (low priority) | 76 × 0.5 = **38** |

**Rejected:** more paid social (12% unsubscribe, ₹274 per visitor), a celebrity headliner (over budget), more reminder emails (no effect).

**Gates (deck slide 3, encoded in the app as data)**

| Bet | Green | Amber | Red |
|---|---|---|---|
| 1 Move money | marginal CAC per verified visitor ≤ ₹165, per channel | ₹166–200 | > ₹200 |
| 2 Show-up | significant lift of +5 pts or more | positive but not yet significant | significant negative, or completion drop over 25% |
| 3 Reactivation | lift of 15+ pts against the holdout (final metric: return rate; the 2026 simulation tracks the early proxy, registration rate, on the same bands) | 8–15 pts | under 8 pts |
| 4 League | 10+ teams | 6–9 teams | under 6 teams, or fan turn-up under 40% |
| 5 Friend pass | 0.2+ invites per two-day attendee | 0.1–0.2 | under 0.1 |

**Guardrails:** capacity 95% of seat-days · marginal CAC ₹200 · NPS +30 · deposit complaints 2%.

## 5. How the product works
- **One data engine (`engine.js`).** Pure functions over one state object. Every view and every AI tool reads from it, so any edit updates every chart, alert, gate and AI answer immediately.
- **The 2026 layer is a SIMULATED demo scenario.** The fest hasn't happened yet, so weekly spend, leads and registrations per campaign are seeded from 2025 cost per registration. Cost per registration rises with spend through a diminishing-returns assumption, `(plan ÷ 2025 spend)^0.4`. Two drifts are added: referral cost rises from T-7 (saturation) and paid social underperforms. Everything is editable on the Execute screen.
- **Projections**
  - Linear: registrations to date + average weekly registrations × weeks left. This understates, because it ignores the late surge.
  - Seasonal: per campaign, registrations to date ÷ the share of 2025 registrations normally in by that week (S), rescaled for campaigns that start later.
  - Attendees = registrations × assumed show rate (2025 channel rate, S, plus 3 pts deposit uplift, A) + 125 walk-ins, capped at 3,584.
- **Pacing.** Plan-to-date = for each campaign, (budget ÷ plan cost per registration) × the 2025 cumulative registration share at that week (S), rescaled for campaigns that start later. One function drives the headline pacing, the alerts, the chart and the gap breakdown. The app raises an alert when registrations are more than 10% behind plan for 2 consecutive weeks, as committed in the deck.
- **Registration bridge.** The campaign plans add up to 2,964 channel registrations (the deck's 2,961 is the same model before per-campaign rounding), plus 240 from the league and 181 from reactivation = 3,385. Adding about 45 from the friend pass, which starts at T-2, gives the deck's 3,430. The waterfall lifts are net incremental *attendees*, not registrations. For example, the league's 240 registrations × 77.5% show = 186 gross visitors, × 0.7 overlap = 130 incremental, and projections apply that 0.7 haircut.
- **Experiments drive the gates; nothing is hard-coded.**
  - Deposit A/B: arm counts feed the 72-hour reconfirmation lift, a two-proportion z-test at 95% confidence, and the drop in sign-up completion. Until the test is significant, projections use the plan's +3-point uplift, labelled A.
  - Reactivation: registration rate in the messaged group against the 20% holdout, with a z-test.
  - League: teams signed **and** fan RSVP rate, so both conditions are enforced.
  - Friend pass: invites per two-day attendee and friend RSVP rate.
  - The figures are seeded as SIM and are editable on **3 · Decide**.
- **CAC definitions.** Blended and projected CAC = campaign spend ÷ campaign-attributed visitors, with walk-ins excluded. The deck's ₹105 is total budget ÷ total attendees.
- **Event-day gate view.** 2025 verified check-ins per hour (S) against an assumed gate capacity of about 313 per hour, as a template for the 2026 hourly dashboard. NPS and deposit complaints are guardrail inputs: they show "no data" until someone enters them, then raise alerts.
- **Diagnosis.** Each channel's registration gap = a volume effect, (spend − plan spend) ÷ plan cost per registration, plus an efficiency effect, actual registrations − spend ÷ plan cost per registration.
- **Simulator.** Moving ₹X from channel A to channel B gives net visitors = X ÷ (B's recent CAC × √(1 + X ÷ B's budget), floored at 90% of B's plan CAC) − X ÷ A's recent CAC. It is checked against A's unspent budget, and B can absorb at most +100% of its own budget. It is labelled as a scenario estimate.
- **Persistence.** State is saved in browser localStorage, so it survives a refresh. It can be exported and imported as JSON, and **Reset** restores the original data.

### AI Growth Copilot
- **Model and key.** An OpenAI chat model (`gpt-4.1-mini`, falling back to `gpt-4o-mini`) is called through a Vercel serverless function, `api/chat.js`. The API key stays on the server.
- **15 tools, all deterministic JavaScript over the live state:**
  - `get_overview`, `get_channels`, `get_trend`, `decompose_gap`, `get_forecast`, `get_bets`
  - `get_target_derivation`, `get_history_2025`
  - `query_2025_people` (flexible filter and group-by over the 2025 person records), `query_2026_campaigns` (flexible aggregation over the campaign weeks)
  - `simulate_reallocation`, `calculate`, `list_tasks`, `propose_task`, `data_coverage`
- **Grounding rules**
  - It may only use numbers from tools and must show the formula behind each one.
  - Every number carries its provenance: S, A, SIM or USER.
  - A diagnosis recipe forces it to call `decompose_gap`, `get_channels` and `get_trend` before explaining a gap.
  - `data_coverage` lists what the data doesn't contain (demographics, 2026 attendance, NPS, competitor fests and so on). The query tools reject unknown fields, so for those questions the copilot says **"the data can't answer this"**.
  - Follow-up questions reuse the previous filters.
- **Path to execution.** `propose_task` checks that the owner is real and the due week isn't in the past, then shows a Confirm/Cancel card. Nothing is saved until the user confirms, after which the task appears on the Execute screen and in the audit log.

## 6. Tools used
- **Product:** vanilla HTML, CSS and JS, Chart.js 4 (CDN), a Vercel serverless function (Node) and the OpenAI Chat Completions API with tool calling.
- **Data preparation:** Python with pandas.
- **Build and review:** Claude was used for building, with ChatGPT and DeepSeek as independent reviewers of the plan and the product. Everything written by AI was checked against the dataset by recomputation.
- **Plans:** Vercel Hobby (free), GitHub free and an OpenAI API key (pay-as-you-go, `gpt-4.1-mini`, fallback `gpt-4o-mini`).
- **Reused / modified / verified:** reused Chart.js and the Inter font from public CDNs (unmodified); everything else (engine, views, copilot tools, prompt) was written for this assignment. Every 2025 number was re-derived in pandas from the original xlsx; the 2026 scenario, the deck model and the copilot answers were cross-checked against each other and reviewed in 3 independent rounds (Claude, ChatGPT, DeepSeek).
- **External sources:** Bengaluru college count (1,106, the most of any district) from [AISHE 2021-22 report, Ministry of Education](https://aishe.gov.in/aishe/reports); everything else comes from the provided dataset (S) or is a labelled assumption (A).

## 7. Setup
1. Fork or clone the repo, then import it on vercel.com/new. No build step is needed.
2. In Settings → Environment Variables, add `OPENAI_API_KEY`. `OPENAI_MODEL` is optional; the default is `gpt-4.1-mini`.
3. Deploy. To run locally, use `npx vercel dev`; a plain static server works for everything except the copilot.

## 8. Testing (changed data, calculations, cannot-answer)
Verified on production (28 Nov 2026): adding 100 referral registrations to the latest week and saving moved the gap from −90 to +10 and the projection from 2,587 to 2,738 (the 2025-seasonality forecast scales the whole remaining curve by the new registrations-to-date, so +100 now also lifts expected future weeks; the linear method moves less); the change survived a page reload, and the copilot's next answer used the new numbers. Unfamiliar questions tested: "+20% referral spend at current cost per registration" (≈60 extra regs, computed with the calculator tool), "2025 college-partner registrants who attended both days" (146, from the 2025 records), "which owner has the most overdue tasks", and "weather on fest day" (correctly: the data can't answer).

- **2025 figures.** The headline numbers (2,050 visitors, 2,800 registrations, ₹2.74L spend, 725 two-day visitors, channel CAC) were recomputed in pandas and match the app.
- **Changed data.** Edit any weekly registrations or spend in **4 · Execute** and the funnel, pacing, gates, forecasts and copilot answers all change, because the copilot re-reads the live state through tools.
- **Example test prompts**
  - "Why are we behind pace?" breaks the gap into volume and efficiency by channel.
  - "What if we move ₹5K instead?" is a follow-up that reuses the earlier channels.
  - "What's the gender split?" gets "the data can't answer this".
  - "Create a task for the referrals owner" produces a Confirm card with the real owner.

**Metric definitions used in the dashboard:** *cost per expected visitor* = spend to date ÷ (registrations to date × expected show rate); *gross marginal CAC* = spend ÷ visitors gained in the receiving channel (₹162 in the plan); *net cost per extra visitor* = spend moved ÷ (visitors gained − visitors lost) (₹319 in the plan). Gates use the gross, per-channel figure.

## 9. Known limitations
- **2026 data is simulated.** Attendee numbers are projections; real attendance can only be observed on event days.
- **Data is saved per browser.** Export and import move it between devices; the upgrade path is Supabase.
- **New bets' show rates and the diminishing-returns exponent are assumptions (A).** The simulator gives scenario estimates, not forecasts.
- **Reach (impressions) isn't tracked in the 2026 scenario.** The 2026 funnel starts at leads.
- **The copilot is an LLM.** All arithmetic is done in tools, but its wording can vary between runs, and very unusual questions may need rephrasing.
