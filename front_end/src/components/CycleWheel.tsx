// oura/front_end/src/components/CycleWheel.tsx
// Radial cycle chart showing the sleep→stress→sleep loop.
// Each day = one arc segment on a ring. Outer arc = sleep score, inner arc = next-day readiness.
// The visual "gap" between them is the stress bridge — colored by severity.
// Imports: d3, DailyRecord | Exports: CycleWheel

import { useRef, useEffect, useState } from 'react';
import * as d3 from 'd3';
import type { DailyRecord } from '../types/oura.js';
import styles from './CycleWheel.module.css';

// ─────────────────────────────────────────────────────────────────────────────

interface Props {
  data: DailyRecord[];
  onSelectDay?: (day: DailyRecord | null) => void;
}

const W = 560;
const H = 560;
const CX = W / 2;
const CY = H / 2;

// Radial bands
const INNER_R  = 70;   // center hole
const READ_R0  = 78;   // readiness inner edge
const READ_R1  = 130;  // readiness outer edge
const BRIDGE_0 = 132;  // stress bridge inner
const BRIDGE_1 = 148;  // stress bridge outer
const SLEEP_R0 = 150;  // sleep inner edge
const SLEEP_R1 = 220;  // sleep outer edge (max score)

const scoreColor = d3.scaleThreshold<number, string>()
  .domain([55, 70, 85])
  .range(['var(--c-bad)', 'var(--c-warn)', 'var(--c-sleep)', 'var(--c-good)']);

const bridgeColor = (sleepScore: number | null, nextReadiness: number | null) => {
  if (sleepScore == null || nextReadiness == null) return 'rgba(100,100,100,0.15)';
  const gap = (sleepScore - nextReadiness);
  // Large positive gap = slept fine but still stressed next day = cycle event
  if (gap > 20) return 'rgba(252,92,101,0.55)';
  if (gap > 10) return 'rgba(247,183,49,0.45)';
  return 'rgba(78,205,196,0.2)';
};

// ─────────────────────────────────────────────────────────────────────────────

export function CycleWheel({ data, onSelectDay }: Props) {
  const svgRef   = useRef<SVGSVGElement>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; day: DailyRecord } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    if (!svgRef.current || data.length === 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const N = data.length;
    const gapRad = N > 60 ? 0.004 : 0.008; // tighter gap when more days
    const angleStep = (2 * Math.PI) / N;

    // Scales: radius proportional to score
    const sleepR = d3.scaleLinear().domain([40, 100]).range([SLEEP_R0 + 4, SLEEP_R1]).clamp(true);
    const readR  = d3.scaleLinear().domain([40, 100]).range([READ_R0 + 4, READ_R1]).clamp(true);

    const g = svg.append('g').attr('transform', `translate(${CX},${CY})`);

    // ── Background rings (guide circles) ─────────────────────────────────────
    [READ_R0, BRIDGE_0, SLEEP_R0, SLEEP_R1].forEach(r => {
      g.append('circle')
        .attr('r', r)
        .attr('fill', 'none')
        .attr('stroke', 'var(--panel-border)')
        .attr('stroke-width', 0.5)
        .attr('opacity', 0.4);
    });

    // Center hole fill
    g.append('circle')
      .attr('r', INNER_R)
      .attr('fill', 'var(--canvas-alt)')
      .attr('stroke', 'var(--panel-border)')
      .attr('stroke-width', 1);

    // ── Arc helper — avoids D3 generic overload issues in TypeScript ─────────
    const arc = (innerR: number, outerR: number, startAngle: number, endAngle: number, cornerR = 0): string => {
      return d3.arc()
        .innerRadius(innerR)
        .outerRadius(outerR)
        .startAngle(startAngle)
        .endAngle(endAngle)
        .cornerRadius(cornerR)
        ({ innerRadius: innerR, outerRadius: outerR, startAngle, endAngle }) ?? '';
    };

    // ── Draw: stress bridge (middle band) ─────────────────────────────────────
    g.selectAll('.bridge')
      .data(data)
      .join('path')
      .attr('class', 'bridge')
      .attr('d', (_d: DailyRecord, i: number) =>
        arc(BRIDGE_0, BRIDGE_1, i * angleStep + gapRad, (i + 1) * angleStep - gapRad)
      )
      .attr('fill', (d: DailyRecord) => bridgeColor(d.sleep_score, d.next_day_readiness))
      .attr('stroke', 'none');

    // ── Draw: readiness arcs (inner band) ────────────────────────────────────
    g.selectAll('.read-arc')
      .data(data)
      .join('path')
      .attr('class', 'read-arc')
      .attr('d', (d: DailyRecord, i: number) =>
        arc(READ_R0, readR(d.readiness_score ?? 0), i * angleStep + gapRad, (i + 1) * angleStep - gapRad, 1)
      )
      .attr('fill', (d: DailyRecord) => scoreColor(d.readiness_score ?? 0))
      .attr('opacity', 0.75)
      .attr('stroke', 'none');

    // ── Draw: sleep arcs (outer band) ────────────────────────────────────────
    const sleepPaths = g.selectAll('.sleep-arc')
      .data(data)
      .join('path')
      .attr('class', 'sleep-arc')
      .attr('d', (d: DailyRecord, i: number) =>
        arc(SLEEP_R0, sleepR(d.sleep_score ?? 0), i * angleStep + gapRad, (i + 1) * angleStep - gapRad, 1)
      )
      .attr('fill', (d: DailyRecord) => scoreColor(d.sleep_score ?? 0))
      .attr('opacity', 0.9)
      .attr('stroke', 'none')
      .attr('cursor', 'pointer');

    // ── Selected ring highlight ───────────────────────────────────────────────
    // (computed per-element in the selected block below)

    // ── Interaction ───────────────────────────────────────────────────────────
    sleepPaths
      .on('mousemove', function (event: MouseEvent, d: DailyRecord) {
        const [mx, my] = d3.pointer(event, svgRef.current!);
        setTooltip({ x: mx, y: my, day: d });
        d3.select(this).attr('opacity', 1).attr('filter', 'brightness(1.2)');
      })
      .on('mouseleave', function () {
        setTooltip(null);
        d3.select(this).attr('opacity', 0.9).attr('filter', null);
      })
      .on('click', (_event: MouseEvent, d: DailyRecord) => {
        setSelected(prev => prev === d.date ? null : d.date);
        onSelectDay?.(selected === d.date ? null : d);
      });

    // ── Selected day highlight ring ───────────────────────────────────────────
    if (selected) {
      const selIdx = data.findIndex(d => d.date === selected);
      if (selIdx >= 0) {
        g.append('path')
          .attr('d', arc(READ_R0 - 4, SLEEP_R1 + 6,
            selIdx * angleStep + gapRad / 2,
            (selIdx + 1) * angleStep - gapRad / 2,
            2)
          )
          .attr('fill', 'none')
          .attr('stroke', 'var(--text)')
          .attr('stroke-width', 1.5)
          .attr('opacity', 0.6);
      }
    }

    // ── Center text: date range summary ──────────────────────────────────────
    const fmtShort = (s: string) => {
      const d = new Date(s + 'T12:00:00');
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    };

    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '-0.6em')
      .attr('fill', 'var(--text-muted)')
      .attr('font-size', '10px')
      .attr('font-family', 'Liberation Serif, Georgia, serif')
      .text(fmtShort(data[0].date));

    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '0.8em')
      .attr('fill', 'var(--text)')
      .attr('font-size', '13px')
      .attr('font-family', 'Liberation Serif, Georgia, serif')
      .attr('font-weight', 'bold')
      .text(`${N} days`);

    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '2.2em')
      .attr('fill', 'var(--text-muted)')
      .attr('font-size', '10px')
      .attr('font-family', 'Liberation Serif, Georgia, serif')
      .text(fmtShort(data[N - 1].date));

    // ── Band labels ───────────────────────────────────────────────────────────
    const labelAngle = -Math.PI / 2; // top of circle
    const labelX = (r: number) => Math.cos(labelAngle - 0.08) * r;
    const labelY = (r: number) => Math.sin(labelAngle - 0.08) * r;

    [
      { r: (READ_R0 + READ_R1) / 2,  text: 'Readiness', anchor: 'end' },
      { r: (SLEEP_R0 + SLEEP_R1) / 2, text: 'Sleep',    anchor: 'end' },
    ].forEach(({ r, text, anchor }) => {
      g.append('text')
        .attr('x', labelX(r))
        .attr('y', labelY(r))
        .attr('text-anchor', anchor)
        .attr('fill', 'var(--text-faint)')
        .attr('font-size', '9px')
        .attr('font-family', 'Liberation Serif, Georgia, serif')
        .attr('letter-spacing', '0.04em')
        .attr('text-transform', 'uppercase')
        .text(text.toUpperCase());
    });

  }, [data, selected, onSelectDay]);

  // ─────────────────────────────────────────────────────────────────────────
  const fmt = (s: string) => new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  return (
    <div className={styles.wrapper}>
      <svg
        ref={svgRef}
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        className={styles.svg}
      />

      {tooltip && (
        <div
          className={styles.tooltip}
          style={{ left: tooltip.x + 16, top: tooltip.y - 16 }}
        >
          <div className={styles.tooltipDate}>{fmt(tooltip.day.date)}</div>
          <div className={styles.tooltipRow}>
            <span className={styles.dot} style={{ background: 'var(--c-sleep)' }} />
            <span>Sleep</span>
            <span className={styles.tooltipVal}>{tooltip.day.sleep_score ?? '—'}</span>
          </div>
          <div className={styles.tooltipRow}>
            <span className={styles.dot} style={{ background: 'var(--c-readiness)' }} />
            <span>Readiness</span>
            <span className={styles.tooltipVal}>{tooltip.day.readiness_score ?? '—'}</span>
          </div>
          <div className={styles.tooltipRow}>
            <span className={styles.dot} style={{ background: 'var(--c-hrv)' }} />
            <span>HRV</span>
            <span className={styles.tooltipVal}>{tooltip.day.average_hrv != null ? `${tooltip.day.average_hrv} ms` : '—'}</span>
          </div>
          {tooltip.day.next_day_readiness != null && (
            <div className={styles.tooltipRow}>
              <span className={styles.dot} style={{ background: 'var(--c-bad)' }} />
              <span>Next-day readiness</span>
              <span className={styles.tooltipVal}>{tooltip.day.next_day_readiness}</span>
            </div>
          )}
        </div>
      )}

      <div className={styles.legend}>
        <div className={styles.legendRow}>
          <span className={styles.legendSwatch} style={{ background: 'var(--c-good)' }} />
          <span>Excellent (85+)</span>
        </div>
        <div className={styles.legendRow}>
          <span className={styles.legendSwatch} style={{ background: 'var(--c-sleep)' }} />
          <span>Good (70–84)</span>
        </div>
        <div className={styles.legendRow}>
          <span className={styles.legendSwatch} style={{ background: 'var(--c-warn)' }} />
          <span>Fair (55–69)</span>
        </div>
        <div className={styles.legendRow}>
          <span className={styles.legendSwatch} style={{ background: 'var(--c-bad)' }} />
          <span>Poor (&lt;55)</span>
        </div>
        <div className={styles.legendRow} style={{ marginTop: 8, borderTop: '1px solid var(--panel-border)', paddingTop: 8 }}>
          <span className={styles.legendBridge} />
          <span>Stress bridge</span>
        </div>
      </div>
    </div>
  );
}
