// oura/front_end/src/components/InsightsPanel.tsx
// Health insight cards: HRV trend, sleep architecture donut, poor cycle events,
// best/worst weeks, bedtime consistency, key stats.
// Imports: d3, Insights | Exports: InsightsPanel

import { useRef, useEffect } from 'react';
import * as d3 from 'd3';
import type { Insights, DailyRecord } from '../types/oura.js';
import styles from './InsightsPanel.module.css';

// ─────────────────────────────────────────────────────────────────────────────

interface Props {
  insights: Insights;
  allData: DailyRecord[];
}

// ─────────────────────────────────────────────────────────────────────────────

function SleepArchitectureDonut({ arch }: { arch: Insights['sleepArchitecture'] }) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current) return;
    const size = 120;
    const r = 48, innerR = 30;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const g = svg.append('g').attr('transform', `translate(${size / 2},${size / 2})`);

    const segments = [
      { label: 'Deep',  value: arch.deepPct,  color: 'var(--c-deep)'  },
      { label: 'REM',   value: arch.remPct,   color: 'var(--c-rem)'   },
      { label: 'Light', value: arch.lightPct, color: 'var(--c-light)' },
    ];

    const pie = d3.pie<typeof segments[0]>()
      .value(d => d.value)
      .sort(null)
      .padAngle(0.03);

    const arc = d3.arc<d3.PieArcDatum<typeof segments[0]>>()
      .innerRadius(innerR)
      .outerRadius(r)
      .cornerRadius(2);

    g.selectAll('path')
      .data(pie(segments))
      .join('path')
      .attr('d', arc)
      .attr('fill', d => d.data.color)
      .attr('opacity', 0.85);

    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '0.35em')
      .attr('fill', 'var(--text)')
      .attr('font-size', '11px')
      .attr('font-family', 'Liberation Serif, Georgia, serif')
      .text(`${Math.round(arch.deepPct + arch.remPct)}%`);

    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '1.5em')
      .attr('fill', 'var(--text-muted)')
      .attr('font-size', '8px')
      .attr('font-family', 'Liberation Serif, Georgia, serif')
      .text('restorative');

  }, [arch]);

  return <svg ref={svgRef} width={120} height={120} />;
}

// ─────────────────────────────────────────────────────────────────────────────

function HRVSparkline({ data }: { data: DailyRecord[] }) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current || data.length === 0) return;

    const W = 200, H = 50;
    const m = { top: 4, right: 4, bottom: 4, left: 4 };

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const pts = data.filter(d => d.average_hrv != null);
    if (pts.length === 0) return;

    const xScale = d3.scaleLinear().domain([0, pts.length - 1]).range([m.left, W - m.right]);
    const yScale = d3.scaleLinear()
      .domain([d3.min(pts, d => d.average_hrv!)! - 2, d3.max(pts, d => d.average_hrv!)! + 2])
      .range([H - m.bottom, m.top]);

    // Compute 7-day rolling average
    const rolling: (number | null)[] = pts.map((_, i) => {
      const window = pts.slice(Math.max(0, i - 6), i + 1);
      const vals = window.map(d => d.average_hrv!).filter(v => v != null);
      return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    });

    const g = svg.append('g');

    // Raw line (faint)
    const rawLine = d3.line<DailyRecord>()
      .defined(d => d.average_hrv != null)
      .x((_, i) => xScale(i))
      .y(d => yScale(d.average_hrv!))
      .curve(d3.curveCatmullRom);

    g.append('path')
      .datum(pts)
      .attr('fill', 'none')
      .attr('stroke', 'var(--c-hrv)')
      .attr('stroke-width', 1)
      .attr('opacity', 0.3)
      .attr('d', rawLine);

    // Rolling average line
    const rollingLine = d3.line<number | null>()
      .defined(v => v != null)
      .x((_, i) => xScale(i))
      .y(v => yScale(v!))
      .curve(d3.curveCatmullRom);

    g.append('path')
      .datum(rolling)
      .attr('fill', 'none')
      .attr('stroke', 'var(--c-hrv)')
      .attr('stroke-width', 2)
      .attr('opacity', 0.9)
      .attr('d', rollingLine);

    // Area fill
    const area = d3.area<DailyRecord>()
      .defined(d => d.average_hrv != null)
      .x((_, i) => xScale(i))
      .y0(H - m.bottom)
      .y1(d => yScale(d.average_hrv!))
      .curve(d3.curveCatmullRom);

    g.append('path')
      .datum(pts)
      .attr('fill', 'var(--c-hrv)')
      .attr('opacity', 0.08)
      .attr('d', area);

  }, [data]);

  return <svg ref={svgRef} width={200} height={50} />;
}

// ─────────────────────────────────────────────────────────────────────────────

function formatBedtime(mins: number): string {
  // mins after midnight — might be e.g. 1380 = 23:00, or 30 = 00:30
  const h = Math.floor(mins / 60) % 24;
  const m = Math.round(mins % 60);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

function formatDate(s: string): string {
  return new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function trendArrow(slope: number): string {
  if (slope > 0.02)  return '↗';
  if (slope < -0.02) return '↘';
  return '→';
}

function trendColor(slope: number): string {
  if (slope > 0.02)  return 'var(--c-good)';
  if (slope < -0.02) return 'var(--c-bad)';
  return 'var(--text-muted)';
}

// ─────────────────────────────────────────────────────────────────────────────

export function InsightsPanel({ insights, allData }: Props) {
  const {
    avgSleepScore, avgReadinessScore, avgHRV,
    sleepReadinessCorr, poorCycleEvents, bestWeek, worstWeek,
    hrvTrend, sleepArchitecture, longestPoorStreak, currentStreak,
    avgBedtimeMinutesAfterMidnight, totalDays,
  } = insights;

  const corrStrength = Math.abs(sleepReadinessCorr);
  const corrLabel =
    corrStrength >= 0.6 ? 'strong' :
    corrStrength >= 0.4 ? 'moderate' :
    corrStrength >= 0.2 ? 'weak' : 'negligible';

  return (
    <div className={styles.grid}>

      {/* ── Key stats row ──────────────────────────────────────────────────── */}
      <div className={`${styles.card} ${styles.statsRow}`}>
        <div className={styles.stat}>
          <span className={styles.statVal} style={{ color: 'var(--c-sleep)' }}>{avgSleepScore}</span>
          <span className={styles.statLabel}>Avg sleep</span>
        </div>
        <div className={styles.divider} />
        <div className={styles.stat}>
          <span className={styles.statVal} style={{ color: 'var(--c-readiness)' }}>{avgReadinessScore}</span>
          <span className={styles.statLabel}>Avg readiness</span>
        </div>
        <div className={styles.divider} />
        <div className={styles.stat}>
          <span className={styles.statVal} style={{ color: 'var(--c-hrv)' }}>{avgHRV} ms</span>
          <span className={styles.statLabel}>Avg HRV</span>
        </div>
        <div className={styles.divider} />
        <div className={styles.stat}>
          <span className={styles.statVal}>{totalDays}</span>
          <span className={styles.statLabel}>Days tracked</span>
        </div>
      </div>

      {/* ── Sleep-stress correlation ────────────────────────────────────────── */}
      <div className={styles.card}>
        <div className={styles.cardTitle}>Sleep → Stress Cycle Strength</div>
        <div className={styles.corrBlock}>
          <span className={styles.corrVal} style={{
            color: corrStrength >= 0.4 ? 'var(--c-bad)' : 'var(--c-good)',
          }}>
            {corrLabel}
          </span>
          <span className={styles.corrR}>r = {sleepReadinessCorr.toFixed(3)}</span>
        </div>
        <p className={styles.cardBody}>
          Poor sleep predicts poor next-day readiness with a {corrLabel} correlation.
          {corrStrength >= 0.4
            ? ' Your recovery is tightly coupled to your sleep quality — prioritizing sleep directly improves stress resilience.'
            : ' Your recovery appears relatively resilient to individual bad nights.'}
        </p>
        <div className={styles.cycleCount}>
          <span className={styles.cycleBadge} style={{ color: 'var(--c-bad)' }}>
            {poorCycleEvents.length}
          </span>
          <span className={styles.cycleLabel}>poor cycle events (&ge;2 consecutive nights of sleep&lt;70 → readiness&lt;70)</span>
        </div>
      </div>

      {/* ── HRV trend ──────────────────────────────────────────────────────── */}
      <div className={styles.card}>
        <div className={styles.cardTitle}>HRV Trend</div>
        <div className={styles.hrvHeader}>
          <span className={styles.trendArrow} style={{ color: trendColor(hrvTrend) }}>
            {trendArrow(hrvTrend)}
          </span>
          <span className={styles.trendLabel} style={{ color: trendColor(hrvTrend) }}>
            {hrvTrend > 0 ? '+' : ''}{(hrvTrend * 30).toFixed(1)} ms / month
          </span>
        </div>
        <HRVSparkline data={allData} />
        <div className={styles.cardFootnote}>7-day rolling average · all {totalDays} days</div>
      </div>

      {/* ── Sleep architecture ─────────────────────────────────────────────── */}
      <div className={styles.card}>
        <div className={styles.cardTitle}>Sleep Architecture</div>
        <div className={styles.archRow}>
          <SleepArchitectureDonut arch={sleepArchitecture} />
          <div className={styles.archLegend}>
            {[
              { label: 'Deep',  pct: sleepArchitecture.deepPct,  color: 'var(--c-deep)',  target: '15–20%' },
              { label: 'REM',   pct: sleepArchitecture.remPct,   color: 'var(--c-rem)',   target: '20–25%' },
              { label: 'Light', pct: sleepArchitecture.lightPct, color: 'var(--c-light)', target: '50–60%' },
            ].map(({ label, pct, color, target }) => (
              <div key={label} className={styles.archItem}>
                <span className={styles.archDot} style={{ background: color }} />
                <span className={styles.archLabel}>{label}</span>
                <span className={styles.archPct} style={{ color }}>{pct.toFixed(1)}%</span>
                <span className={styles.archTarget}>target {target}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Streak ─────────────────────────────────────────────────────────── */}
      <div className={styles.card}>
        <div className={styles.cardTitle}>Poor Sleep Streaks</div>
        <div className={styles.streakRow}>
          <div className={styles.streakStat}>
            <span className={styles.streakVal} style={{ color: 'var(--c-bad)' }}>{longestPoorStreak}</span>
            <span className={styles.streakLabel}>longest streak (days &lt;70)</span>
          </div>
          <div className={styles.streakStat}>
            <span className={styles.streakVal} style={{ color: currentStreak > 0 ? 'var(--c-warn)' : 'var(--c-good)' }}>
              {currentStreak}
            </span>
            <span className={styles.streakLabel}>current streak</span>
          </div>
        </div>
        {currentStreak > 2 && (
          <div className={styles.alert}>
            You are currently in a {currentStreak}-day poor sleep streak. HRV and readiness are likely suppressed.
          </div>
        )}
      </div>

      {/* ── Bedtime ────────────────────────────────────────────────────────── */}
      <div className={styles.card}>
        <div className={styles.cardTitle}>Avg Bedtime</div>
        <div className={styles.bedtime}>{formatBedtime(avgBedtimeMinutesAfterMidnight)}</div>
        <p className={styles.cardBody}>
          Consistent bedtimes (±30 min) are strongly associated with higher deep sleep %. Irregular sleep timing reduces readiness even when total duration is adequate.
        </p>
      </div>

      {/* ── Best week ──────────────────────────────────────────────────────── */}
      {bestWeek && (
        <div className={`${styles.card} ${styles.weekCard}`}>
          <div className={styles.cardTitle}>Best Week</div>
          <div className={styles.weekDates}>{formatDate(bestWeek.start)} – {formatDate(bestWeek.end)}</div>
          <div className={styles.weekStats}>
            <span style={{ color: 'var(--c-sleep)' }}>Sleep {bestWeek.avgSleep}</span>
            <span style={{ color: 'var(--c-readiness)' }}>Readiness {bestWeek.avgReadiness}</span>
            <span style={{ color: 'var(--c-hrv)' }}>HRV {bestWeek.avgHRV} ms</span>
          </div>
        </div>
      )}

      {/* ── Worst week ─────────────────────────────────────────────────────── */}
      {worstWeek && (
        <div className={`${styles.card} ${styles.weekCard}`}>
          <div className={styles.cardTitle}>Worst Week</div>
          <div className={styles.weekDates}>{formatDate(worstWeek.start)} – {formatDate(worstWeek.end)}</div>
          <div className={styles.weekStats}>
            <span style={{ color: 'var(--c-sleep)' }}>Sleep {worstWeek.avgSleep}</span>
            <span style={{ color: 'var(--c-readiness)' }}>Readiness {worstWeek.avgReadiness}</span>
            <span style={{ color: 'var(--c-hrv)' }}>HRV {worstWeek.avgHRV} ms</span>
          </div>
        </div>
      )}

      {/* ── Cycle events list ──────────────────────────────────────────────── */}
      {poorCycleEvents.length > 0 && (
        <div className={`${styles.card} ${styles.cycleCard}`}>
          <div className={styles.cardTitle}>Cycle Events — Worst Periods</div>
          <div className={styles.eventList}>
            {poorCycleEvents
              .sort((a, b) => b.days - a.days)
              .slice(0, 6)
              .map(ev => (
                <div key={ev.start} className={styles.eventRow}>
                  <span className={styles.eventDate}>{formatDate(ev.start)}</span>
                  <span className={styles.eventDays}>{ev.days}d</span>
                  <span className={styles.eventScore} style={{ color: 'var(--c-sleep)' }}>{ev.avgSleep}</span>
                  <span className={styles.eventScore} style={{ color: 'var(--c-readiness)' }}>{ev.avgReadiness}</span>
                </div>
              ))}
          </div>
          <div className={styles.eventHeader}>
            <span />
            <span>Duration</span>
            <span>Avg sleep</span>
            <span>Avg readiness</span>
          </div>
        </div>
      )}

    </div>
  );
}
