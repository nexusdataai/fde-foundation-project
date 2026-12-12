# Red Alpha user guide

Red Alpha checks a **U.S. air trip** (city pair and date) for disruption risk. It combines FAA airport status, National Weather Service forecast and alerts, and aviation weather (flight category). It does **not** look up a specific airline or flight number.

![Red Alpha console after assessing New York to San Francisco](./red-alpha-ui.png)

The screenshot shows a completed check: **moderate** risk for New York → San Francisco (tomorrow), with a ground delay at Newark (EWR) and a cold-weather advisory at San Francisco (SFO). The right rail lists the same source facts.

---

## Start the app

```bash
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -e .
export PYTHONPATH=src
uvicorn red_alpha.app:app --port 8100

cd ../frontend && npm install && npm run dev
```

Open **http://localhost:5174**.

Without `ANTHROPIC_API_KEY` or `OPENAI_API_KEY`, the assessment still uses live weather and FAA data. The written summary is a **template** (the model dropdown shows “template”). With a key, the same facts are written up by Claude or GPT.

---

## Check a trip

1. Enter **Origin**, **Destination**, and **When**.
2. Click **Check trip**.
3. Red Alpha creates a trip in the left rail, fetches the feeds, scores risk, and writes the assessment in the center.

**When** can be `today`, `tomorrow`, a weekday (`friday`), `in 3 days`, or `YYYY-MM-DD`. Forecasts cover about **seven days**. Past that window, the forecast is marked unavailable and the score uses current airport status only.

**Cities** must be in the built-in U.S. metro table (for example New York, San Francisco, Chicago, Denver, Los Angeles, Boston). An unknown city (for example Paris) is rejected with an error instead of guessing.

The left rail already has two sample trips (New York → San Francisco, Chicago → Denver). Click one, then **Assess trip** if it is still **pending**.

---

## Read the screen

| Area | What it shows |
|------|----------------|
| **Left rail** | Trips with risk (`pending`, `low`, `moderate`, `high`), route, and date |
| **Top form** | New origin / destination / when |
| **Risk banner** | One-line score and the main drivers |
| **Center thread** | Assessment text, sources used, tools called |
| **Right rail (Evidence)** | FAA events, NWS forecast, alerts, METAR flight category, playbooks |

### Risk levels

- **High** — closure, ground stop, or an NWS **warning** that covers the travel date  
- **Moderate** — ground delay, arrival/departure delay, IFR/LIFR, or an NWS watch/advisory  
- **Low** — no matching FAA event, VFR or MVFR, no relevant alert  
- **Pending** — not assessed yet, or FAA, alerts, and aviation weather all failed  

If one airport in a metro is worse than another on the **same end** of the trip, the summary may name a cleaner alternate (for example Oakland when SFO is the problem). JFK is not offered as an alternate for an SFO problem.

---

## Follow-up questions

Use the box at the bottom (placeholder: “What if I leave a day later?”). Questions stay on the **same trip**. Examples:

- What if I use Newark instead?  
- Should I leave a day later?  
- Is JFK clearer than EWR?

The app re-fetches sources and scores again. It still will not invent an airline delay.

---

## What Red Alpha does not do

- No flight numbers or seat inventory  
- No driving or rail  
- No login or saved accounts (trips live in the API process until restart)  
- Weather and FAA feeds can lag or be empty on a quiet day — that is a real empty picture, not a crash  

Technical design: [ARCHITECTURE.md](./ARCHITECTURE.md).
