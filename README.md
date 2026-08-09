# oura-sleep-lag-viz

Interactive visualization of 460 days of Oura Ring data, built to answer one question:
**does a bad night's sleep show up in the next day's readiness?**

**Status:** working — runs locally via `./start.sh`, not deployed · **Platform:** web (React + Fastify)

The premise is the "lag": Oura reports a sleep score for last night and a readiness
score for today, and the interesting relationship is between *last night's sleep* and
*tomorrow's* readiness — not the two numbers printed on the same screen. Every view
here is built around that one-day offset.

## What it does

- Computes the **Pearson correlation** between sleep score and *next-day* readiness
  across the full history
- Detects **poor-cycle streaks** — runs where both sleep and next-day readiness stay
  below 70 — and reports each with start, end, length, and averages
- Scores every rolling **7-day window** to surface the best and worst weeks
- Breaks down **sleep architecture** (deep / REM / light as a share of total sleep)
- Tracks **HRV trend** via a least-squares slope, and average bedtime as minutes
  after midnight

## The lag view

`TimelineChart` has a **lag toggle** that shifts the readiness series back one day.
With it off, the two lines look loosely related. With it on, the relationship the
correlation number describes becomes visible directly. That toggle is the point of
the project.

## Data flow

```
Oura trends CSV export  (461 rows × 54 columns, 2024-12-22 → 2026-03-27)
        ↓  data_processing/csv_to_sql.py   — pandas, per-table column maps, type coercion
SQLite  (sleep · readiness · activity — 460 rows each)
        ↓  back_end/  — Fastify + sql.js, aggregation in SQL and TypeScript
JSON API  (/data/range · /data · /data/insights · /health)
        ↓  front_end/ — React 18 + d3 v7
5 charts
```

Data comes from Oura's **CSV export**, not the API — there is a session-ingest path
in `csv_to_sql.py` (`insert_sleep_sessions`) written against the API's per-session
shape, but it is unused and `sleep_sessions` is empty.

## Charts

| Component | Chart |
|---|---|
| `TimelineChart` | Multi-series line/area, `d3.brushX` range selector, toggleable series, lag mode |
| `CycleWheel` | Radial wheel, one arc per day, colored by the sleep-to-next-day-readiness gap |
| `CorrelationPlot` | Scatter of sleep vs. next-day readiness with the r value |
| `InsightsPanel` | Sleep-architecture donut + HRV sparkline with a 7-day rolling average |

d3 is used directly — no charting library.

## Stack

- **Front end:** React 18, TypeScript, Vite, d3 v7, CSS modules
- **Back end:** Fastify, sql.js, TypeScript
- **ETL:** Python, pandas
- **Store:** SQLite

## Running it

```bash
./start.sh
```

Starts the Fastify API and the Vite dev server together; Ctrl-C stops both. To
rebuild the database from a fresh export, drop the CSV in `data/` and run:

```bash
python data_processing/csv_to_sql.py
```

## Notes

This is a single-user analysis tool over one person's export, not a product. There is
no auth, no live sync, and no multi-user support — refreshing the data means re-running
the ETL. `sleep_sessions` is defined but unpopulated.
