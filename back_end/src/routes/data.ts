// oura/back_end/src/routes/data.ts
// All data endpoints for the Oura visualization app.
// Routes: GET /data/daily, GET /data/range, GET /data/insights
// Imports: db, types

import type { FastifyPluginAsync } from 'fastify';
import type { Database } from 'sql.js';
import { toRows } from '../db/db.js';
import type { DailyRecord, DateRange, Insights, PoorCycleEvent, WeekSummary } from '../types/index.js';

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function pearsonR(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 2) return 0;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, dx2 = 0, dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx, dy = ys[i] - my;
    num += dx * dy; dx2 += dx * dx; dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  return denom === 0 ? 0 : num / denom;
}

function linearSlope(ys: number[]): number {
  const n = ys.length;
  if (n < 2) return 0;
  const mx = (n - 1) / 2;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, denom = 0;
  for (let i = 0; i < n; i++) {
    num   += (i - mx) * (ys[i] - my);
    denom += (i - mx) * (i - mx);
  }
  return denom === 0 ? 0 : num / denom;
}

function minutesAfterMidnight(isoString: string): number {
  const match = isoString.match(/T(\d{2}):(\d{2})/);
  if (!match) return 0;
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

const avg = (arr: number[]) =>
  arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

// ─────────────────────────────────────────────────────────────────────────────
// Route plugin — receives db from server.ts
// ─────────────────────────────────────────────────────────────────────────────

export function buildDataRoutes(db: Database): FastifyPluginAsync {
  return async (fastify) => {

    // GET /api/data/range
    fastify.get('/data/range', async (_req, reply) => {
      const rows = toRows<DateRange>(db.exec(`SELECT MIN(date) as min, MAX(date) as max FROM sleep`));
      return reply.send(rows[0] ?? { min: '', max: '' });
    });

    // GET /api/data/daily?from=YYYY-MM-DD&to=YYYY-MM-DD
    fastify.get<{ Querystring: { from?: string; to?: string } }>(
      '/data/daily',
      async (req, reply) => {
        const rangeRows = toRows<DateRange>(db.exec(`SELECT MIN(date) as min, MAX(date) as max FROM sleep`));
        const range = rangeRows[0] ?? { min: '', max: '' };
        const from  = req.query.from ?? range.min;
        const to    = req.query.to   ?? range.max;

        // sql.js doesn't support ? placeholders in the same way — use template strings
        // Safe here because from/to come from date pickers or internal defaults (not raw user text).
        // We still validate they look like dates before interpolating.
        const safeDateRe = /^\d{4}-\d{2}-\d{2}$/;
        if (!safeDateRe.test(from) || !safeDateRe.test(to)) {
          return reply.status(400).send({ error: 'Invalid date format' });
        }

        const sql = `
          WITH base AS (
            SELECT
              s.date,
              s.sleep_score,
              s.average_hrv,
              ROUND(s.total_sleep_duration / 3600.0, 2)  AS total_sleep_hours,
              ROUND(s.deep_sleep_duration  / 3600.0, 2)  AS deep_sleep_hours,
              ROUND(s.rem_sleep_duration   / 3600.0, 2)  AS rem_sleep_hours,
              ROUND(s.light_sleep_duration / 3600.0, 2)  AS light_sleep_hours,
              s.sleep_efficiency,
              s.sleep_latency,
              s.restless_sleep,
              s.respiratory_rate,
              s.bedtime_start,
              s.bedtime_end,
              r.readiness_score,
              r.recovery_index_score,
              r.hrv_balance_score,
              r.average_resting_heart_rate,
              r.lowest_resting_heart_rate,
              r.temperature_deviation,
              a.activity_score,
              a.steps,
              a.total_burn,
              a.inactive_time,
              a.high_activity_time,
              a.medium_activity_time,
              a.low_activity_time
            FROM sleep s
            LEFT JOIN readiness r ON s.date = r.date
            LEFT JOIN activity  a ON s.date = a.date
            ORDER BY s.date
          )
          SELECT
            *,
            LEAD(readiness_score, 1) OVER (ORDER BY date) AS next_day_readiness,
            LAG(sleep_score,      1) OVER (ORDER BY date) AS prev_night_sleep,
            LAG(average_hrv,      1) OVER (ORDER BY date) AS prev_night_hrv
          FROM base
          WHERE date BETWEEN '${from}' AND '${to}'
          ORDER BY date
        `;

        const rows = toRows<DailyRecord>(db.exec(sql));
        return reply.send(rows);
      }
    );

    // GET /api/data/insights
    fastify.get('/data/insights', async (_req, reply) => {
      const sql = `
        WITH base AS (
          SELECT
            s.date,
            s.sleep_score,
            s.average_hrv,
            s.total_sleep_duration,
            s.deep_sleep_duration,
            s.rem_sleep_duration,
            s.light_sleep_duration,
            s.bedtime_start,
            r.readiness_score
          FROM sleep s
          LEFT JOIN readiness r ON s.date = r.date
          ORDER BY s.date
        )
        SELECT
          *,
          LEAD(readiness_score, 1) OVER (ORDER BY date) AS next_day_readiness
        FROM base
        ORDER BY date
      `;

      type RawRow = {
        date: string;
        sleep_score: number | null;
        average_hrv: number | null;
        total_sleep_duration: number | null;
        deep_sleep_duration: number | null;
        rem_sleep_duration: number | null;
        light_sleep_duration: number | null;
        bedtime_start: string | null;
        readiness_score: number | null;
        next_day_readiness: number | null;
      };

      const allRows = toRows<RawRow>(db.exec(sql));

      // ── Averages ──────────────────────────────────────────────────────────
      const sleepScores = allRows.map(r => r.sleep_score).filter((v): v is number => v != null);
      const readScores  = allRows.map(r => r.readiness_score).filter((v): v is number => v != null);
      const hrvs        = allRows.map(r => r.average_hrv).filter((v): v is number => v != null);

      // ── Correlation ───────────────────────────────────────────────────────
      const corrPairs = allRows.filter(r => r.sleep_score != null && r.next_day_readiness != null);
      const sleepReadinessCorr = pearsonR(
        corrPairs.map(r => r.sleep_score as number),
        corrPairs.map(r => r.next_day_readiness as number),
      );

      // ── HRV trend ─────────────────────────────────────────────────────────
      const hrvTrend = linearSlope(hrvs);

      // ── Sleep architecture ────────────────────────────────────────────────
      const withArch = allRows.filter(r =>
        r.total_sleep_duration && r.deep_sleep_duration && r.rem_sleep_duration && r.light_sleep_duration
      );
      const avgDeepPct  = withArch.length ? avg(withArch.map(r => (r.deep_sleep_duration! / r.total_sleep_duration!) * 100)) : 0;
      const avgRemPct   = withArch.length ? avg(withArch.map(r => (r.rem_sleep_duration!  / r.total_sleep_duration!) * 100)) : 0;
      const avgLightPct = withArch.length ? avg(withArch.map(r => (r.light_sleep_duration! / r.total_sleep_duration!) * 100)) : 0;

      // ── Poor cycle events ─────────────────────────────────────────────────
      const poorCycleEvents: PoorCycleEvent[] = [];
      let cycleStart: number | null = null;
      let cycleRows: RawRow[] = [];

      for (let i = 0; i < allRows.length; i++) {
        const row = allRows[i];
        const poorSleep     = (row.sleep_score ?? 100) < 70;
        const poorReadiness = (row.next_day_readiness ?? 100) < 70;

        if (poorSleep && poorReadiness) {
          if (cycleStart === null) cycleStart = i;
          cycleRows.push(row);
        } else {
          if (cycleStart !== null && cycleRows.length >= 2) {
            const sArr = cycleRows.map(r => r.sleep_score).filter((v): v is number => v != null);
            const rArr = cycleRows.map(r => r.readiness_score).filter((v): v is number => v != null);
            poorCycleEvents.push({
              start: cycleRows[0].date,
              end:   cycleRows[cycleRows.length - 1].date,
              days:  cycleRows.length,
              avgSleep:     Math.round(avg(sArr) * 10) / 10,
              avgReadiness: Math.round(avg(rArr) * 10) / 10,
            });
          }
          cycleStart = null; cycleRows = [];
        }
      }

      // ── Streaks ───────────────────────────────────────────────────────────
      let longest = 0, streak = 0;
      for (const row of allRows) {
        if ((row.sleep_score ?? 100) < 70) { streak++; if (streak > longest) longest = streak; }
        else streak = 0;
      }
      let current = 0;
      for (let i = allRows.length - 1; i >= 0; i--) {
        if ((allRows[i].sleep_score ?? 100) < 70) current++;
        else break;
      }

      // ── Best/worst 7-day windows ──────────────────────────────────────────
      let bestWeek: WeekSummary | null = null;
      let worstWeek: WeekSummary | null = null;

      for (let i = 0; i <= allRows.length - 7; i++) {
        const window = allRows.slice(i, i + 7);
        const wSleep = avg(window.map(r => r.sleep_score).filter((v): v is number => v != null));
        const wRead  = avg(window.map(r => r.readiness_score).filter((v): v is number => v != null));
        const wHRV   = avg(window.map(r => r.average_hrv).filter((v): v is number => v != null));
        const combined = wSleep + wRead;

        const summary: WeekSummary = {
          start: window[0].date, end: window[6].date,
          avgSleep:    Math.round(wSleep * 10) / 10,
          avgReadiness:Math.round(wRead  * 10) / 10,
          avgHRV:      Math.round(wHRV   * 10) / 10,
        };
        if (!bestWeek  || combined > bestWeek.avgSleep  + bestWeek.avgReadiness)  bestWeek  = summary;
        if (!worstWeek || combined < worstWeek.avgSleep + worstWeek.avgReadiness) worstWeek = summary;
      }

      // ── Bedtime ───────────────────────────────────────────────────────────
      const bedtimes = allRows
        .filter(r => r.bedtime_start)
        .map(r => minutesAfterMidnight(r.bedtime_start!));

      const insights: Insights = {
        avgSleepScore:     Math.round(avg(sleepScores) * 10) / 10,
        avgReadinessScore: Math.round(avg(readScores)  * 10) / 10,
        avgHRV:            Math.round(avg(hrvs)        * 10) / 10,
        sleepReadinessCorr: Math.round(sleepReadinessCorr * 1000) / 1000,
        poorCycleEvents,
        bestWeek, worstWeek,
        hrvTrend: Math.round(hrvTrend * 10000) / 10000,
        sleepArchitecture: {
          deepPct:  Math.round(avgDeepPct  * 10) / 10,
          remPct:   Math.round(avgRemPct   * 10) / 10,
          lightPct: Math.round(avgLightPct * 10) / 10,
        },
        longestPoorStreak: longest,
        currentStreak:     current,
        avgBedtimeMinutesAfterMidnight: Math.round(avg(bedtimes)),
        totalDays: allRows.length,
      };

      return reply.send(insights);
    });
  };
}
