// oura/front_end/src/screens/Dashboard.tsx
// Main dashboard: cycle wheel, timeline chart, correlation plot, insights panel.
// Canvas-based layout with tab navigation via CSS transforms.
// Imports: context, all visualization components | Exports: Dashboard

import { useState } from 'react';
import { useData } from '../context/DataContext.js';
import { useTheme } from '../context/ThemeContext.js';
import { CycleWheel } from '../components/CycleWheel.js';
import { TimelineChart } from '../components/TimelineChart.js';
import { CorrelationPlot } from '../components/CorrelationPlot.js';
import { InsightsPanel } from '../components/InsightsPanel.js';
import type { DailyRecord, ThemeName } from '../types/oura.js';
import styles from './Dashboard.module.css';

// ─────────────────────────────────────────────────────────────────────────────

type Tab = 'cycle' | 'timeline' | 'correlation' | 'insights';

const TABS: { id: Tab; label: string; desc: string }[] = [
  { id: 'cycle',       label: 'Cycle Wheel',   desc: 'Sleep & stress loop' },
  { id: 'timeline',    label: 'Timeline',       desc: 'All metrics over time' },
  { id: 'correlation', label: 'Correlation',    desc: 'Sleep → next-day stress' },
  { id: 'insights',    label: 'Insights',       desc: 'Health analysis' },
];

// ─────────────────────────────────────────────────────────────────────────────

export function Dashboard() {
  const { filtered, allData, insights, dateRange, setDateRange, loading, error } = useData();
  const { theme, setTheme, themeNames } = useTheme();
  const [activeTab, setActiveTab]       = useState<Tab>('cycle');
  const [selectedDay, setSelectedDay]   = useState<DailyRecord | null>(null);

  if (loading) return <div className={styles.loader}><div className={styles.loaderRing} /><span>Loading Oura data...</span></div>;
  if (error)   return <div className={styles.error}>Error: {error}</div>;

  const fmt = (s: string) => new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const corrR = insights?.sleepReadinessCorr ?? 0;

  return (
    <div className={styles.shell}>

      {/* ── Header ────────────────────────────────────────────────────────── */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <h1 className={styles.title}>Oura</h1>
          <span className={styles.subtitle}>Sleep &amp; Stress Intelligence</span>
        </div>

        <div className={styles.headerRight}>
          <div className={styles.dateRange}>
            <span className={styles.dateLabel}>Viewing</span>
            <span className={styles.dateDates}>{fmt(dateRange[0])} – {fmt(dateRange[1])}</span>
            <span className={styles.dateCount}>{filtered.length} days</span>
          </div>

          <div className={styles.themeSelector}>
            {themeNames.map(t => (
              <button
                key={t}
                className={`${styles.themeBtn} ${theme === t ? styles.themeBtnActive : ''}`}
                onClick={() => setTheme(t as ThemeName)}
                title={t}
              />
            ))}
          </div>
        </div>
      </header>

      {/* ── Tab nav ───────────────────────────────────────────────────────── */}
      <nav className={styles.nav}>
        {TABS.map(tab => (
          <button
            key={tab.id}
            className={`${styles.navTab} ${activeTab === tab.id ? styles.navTabActive : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            <span className={styles.navLabel}>{tab.label}</span>
            <span className={styles.navDesc}>{tab.desc}</span>
          </button>
        ))}
      </nav>

      {/* ── Main content ──────────────────────────────────────────────────── */}
      <main className={styles.main}>

        {/* Cycle Wheel ────────────────────────────────────────────────────── */}
        {activeTab === 'cycle' && (
          <div className={styles.cycleLayout}>
            <div className={styles.cycleLeft}>
              <div className={styles.panelHeader}>
                <h2 className={styles.panelTitle}>Sleep–Stress Cycle</h2>
                <p className={styles.panelDesc}>
                  Each segment is one day. Outer ring = sleep score, inner ring = next-day readiness.
                  The bridge band between them glows red when poor sleep predicts poor recovery.
                  Hover to inspect. Click to select.
                </p>
              </div>
              {filtered.length > 0 && (
                <CycleWheel
                  data={filtered.slice(-Math.min(filtered.length, 90))}
                  onSelectDay={setSelectedDay}
                />
              )}
            </div>

            <div className={styles.cycleRight}>
              {selectedDay ? (
                <DayDetail day={selectedDay} />
              ) : (
                <CycleGuide corrR={corrR} poorEvents={insights?.poorCycleEvents.length ?? 0} />
              )}
            </div>
          </div>
        )}

        {/* Timeline ───────────────────────────────────────────────────────── */}
        {activeTab === 'timeline' && (
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>Health Timeline</h2>
              <p className={styles.panelDesc}>
                Multi-series view of all your metrics. Toggle the <strong>Lag</strong> button to shift
                the readiness line back one day — revealing how last night's sleep score predicts
                today's stress level. Drag the bottom brush to zoom.
              </p>
            </div>
            <TimelineChart
              data={filtered}
              allData={allData}
              dateRange={dateRange}
              onRangeChange={setDateRange}
            />
          </div>
        )}

        {/* Correlation ─────────────────────────────────────────────────────── */}
        {activeTab === 'correlation' && (
          <div className={styles.corrLayout}>
            <div className={styles.panel}>
              <div className={styles.panelHeader}>
                <h2 className={styles.panelTitle}>Sleep → Next-Day Readiness</h2>
                <p className={styles.panelDesc}>
                  Each dot is one night. X = sleep score, Y = readiness score the following day.
                  Color = HRV (green = high HRV = better recovery even after poor sleep).
                  The dashed line is the OLS regression.
                </p>
              </div>
              <div className={styles.corrPlotWrap}>
                <CorrelationPlot data={filtered} corrR={corrR} />
              </div>
            </div>

            <div className={styles.corrSidebar}>
              <div className={styles.card}>
                <div className={styles.cardTitle}>Interpreting the plot</div>
                <p className={styles.cardBody}>
                  A tight upward cluster means sleep quality reliably predicts your recovery.
                  Points above the line are days you recovered better than expected — often correlated with high HRV.
                  Points below the line are days stress persisted despite decent sleep.
                </p>
              </div>
              <div className={styles.card}>
                <div className={styles.cardTitle}>Correlation coefficient</div>
                <div className={styles.corrBig} style={{
                  color: Math.abs(corrR) >= 0.4 ? 'var(--c-bad)' : 'var(--c-good)',
                }}>
                  r = {corrR.toFixed(3)}
                </div>
                <p className={styles.cardBody}>
                  {Math.abs(corrR) >= 0.6 && 'Strong relationship — your sleep quality is the primary lever for next-day stress.'}
                  {Math.abs(corrR) >= 0.4 && Math.abs(corrR) < 0.6 && 'Moderate relationship — sleep matters but other factors (exercise, temperature, stress) also play a significant role.'}
                  {Math.abs(corrR) < 0.4 && 'Weak relationship — your recovery appears resilient to individual bad nights, or the cycle operates over longer windows.'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Insights ────────────────────────────────────────────────────────── */}
        {activeTab === 'insights' && insights && (
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>Health Insights</h2>
              <p className={styles.panelDesc}>
                Computed across all {insights.totalDays} days of tracked data.
              </p>
            </div>
            <InsightsPanel insights={insights} allData={allData} />
          </div>
        )}

      </main>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sub-components

function DayDetail({ day }: { day: DailyRecord }) {
  const fmt = (s: string) => new Date(s + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });

  const scoreColor = (v: number | null) => {
    if (v == null) return 'var(--text-muted)';
    if (v >= 85) return 'var(--c-good)';
    if (v >= 70) return 'var(--c-sleep)';
    if (v >= 55) return 'var(--c-warn)';
    return 'var(--c-bad)';
  };

  const fmtHours = (h: number | null) =>
    h != null ? `${Math.floor(h)}h ${Math.round((h % 1) * 60)}m` : '—';

  const fmtBedtime = (s: string | null) => {
    if (!s) return '—';
    const match = s.match(/T(\d{2}:\d{2})/);
    return match ? match[1] : '—';
  };

  return (
    <div className={styles.dayDetail}>
      <div className={styles.dayDate}>{fmt(day.date)}</div>

      <div className={styles.dayScores}>
        {[
          { label: 'Sleep', val: day.sleep_score, color: 'var(--c-sleep)' },
          { label: 'Readiness', val: day.readiness_score, color: 'var(--c-readiness)' },
          { label: 'Activity', val: day.activity_score, color: 'var(--c-activity)' },
        ].map(({ label, val }) => (
          <div key={label} className={styles.dayScore}>
            <span className={styles.dayScoreVal} style={{ color: scoreColor(val) }}>{val ?? '—'}</span>
            <span className={styles.dayScoreLabel}>{label}</span>
          </div>
        ))}
      </div>

      <div className={styles.daySection}>SLEEP</div>
      <div className={styles.dayGrid}>
        <MetricRow label="HRV" value={day.average_hrv != null ? `${day.average_hrv} ms` : '—'} color="var(--c-hrv)" />
        <MetricRow label="Total" value={fmtHours(day.total_sleep_hours)} />
        <MetricRow label="Deep" value={fmtHours(day.deep_sleep_hours)} color="var(--c-deep)" />
        <MetricRow label="REM" value={fmtHours(day.rem_sleep_hours)} color="var(--c-rem)" />
        <MetricRow label="Light" value={fmtHours(day.light_sleep_hours)} color="var(--c-light)" />
        <MetricRow label="Efficiency" value={day.sleep_efficiency != null ? `${day.sleep_efficiency}%` : '—'} />
        <MetricRow label="Bedtime" value={fmtBedtime(day.bedtime_start)} />
        <MetricRow label="Restless" value={day.restless_sleep != null ? `${day.restless_sleep} min` : '—'} />
        <MetricRow label="Resp rate" value={day.respiratory_rate != null ? `${day.respiratory_rate.toFixed(1)}/min` : '—'} />
      </div>

      <div className={styles.daySection}>RECOVERY</div>
      <div className={styles.dayGrid}>
        <MetricRow label="Recovery index" value={day.recovery_index_score ?? '—'} />
        <MetricRow label="HRV balance" value={day.hrv_balance_score ?? '—'} />
        <MetricRow label="Resting HR" value={day.average_resting_heart_rate != null ? `${day.average_resting_heart_rate.toFixed(0)} bpm` : '—'} />
        <MetricRow label="Temp deviation" value={day.temperature_deviation != null ? `${day.temperature_deviation > 0 ? '+' : ''}${day.temperature_deviation.toFixed(2)}°C` : '—'} />
        <MetricRow label="Next-day readiness" value={day.next_day_readiness ?? '—'} color={scoreColor(day.next_day_readiness)} />
      </div>

      <div className={styles.daySection}>ACTIVITY</div>
      <div className={styles.dayGrid}>
        <MetricRow label="Steps" value={day.steps != null ? day.steps.toLocaleString() : '—'} color="var(--c-activity)" />
        <MetricRow label="Calories" value={day.total_burn != null ? `${day.total_burn} kcal` : '—'} />
        <MetricRow label="High activity" value={day.high_activity_time != null ? fmtHours(day.high_activity_time / 3600) : '—'} />
      </div>
    </div>
  );
}

function MetricRow({ label, value, color }: { label: string; value: string | number; color?: string }) {
  return (
    <div className={styles.metricRow}>
      <span className={styles.metricLabel}>{label}</span>
      <span className={styles.metricVal} style={color ? { color } : {}}>{String(value)}</span>
    </div>
  );
}

function CycleGuide({ corrR, poorEvents }: { corrR: number; poorEvents: number }) {
  return (
    <div className={styles.cycleGuide}>
      <div className={styles.guideTitle}>Reading the Wheel</div>
      <p className={styles.guideBody}>
        The wheel shows your last 90 days. Each wedge is one night of sleep.
      </p>

      <div className={styles.guideItem}>
        <div className={styles.guideBand} style={{ background: 'var(--c-sleep)', opacity: 0.85 }} />
        <div>
          <strong>Outer ring</strong> — sleep score. Taller = better sleep.
        </div>
      </div>
      <div className={styles.guideItem}>
        <div className={styles.guideBand} style={{ background: 'var(--c-readiness)', opacity: 0.75 }} />
        <div>
          <strong>Inner ring</strong> — next-day readiness. Taller = better recovery.
        </div>
      </div>
      <div className={styles.guideItem}>
        <div className={styles.guideBand} style={{ background: 'rgba(252,92,101,0.55)' }} />
        <div>
          <strong>Bridge band</strong> — red means sleep was decent but readiness still suffered.
          That's the stress cycle at work.
        </div>
      </div>

      <div className={styles.guideStat}>
        <span className={styles.guideStatVal} style={{ color: Math.abs(corrR) >= 0.4 ? 'var(--c-bad)' : 'var(--c-good)' }}>
          r = {corrR.toFixed(3)}
        </span>
        <span className={styles.guideStatLabel}>sleep–readiness correlation</span>
      </div>
      <div className={styles.guideStat}>
        <span className={styles.guideStatVal} style={{ color: poorEvents > 5 ? 'var(--c-bad)' : 'var(--c-warn)' }}>
          {poorEvents}
        </span>
        <span className={styles.guideStatLabel}>poor cycle events detected</span>
      </div>

      <p className={styles.guideHint}>Click any segment to inspect that day in detail.</p>
    </div>
  );
}
