// oura/front_end/src/components/TimelineChart.tsx
// Multi-series line chart: sleep score, readiness score, HRV across time.
// Key feature: "lag mode" shifts the readiness line -1 day to reveal
// how last night's sleep predicts today's stress/readiness.
// Imports: d3, DailyRecord | Exports: TimelineChart

import { useRef, useEffect, useState, useCallback } from 'react';
import * as d3 from 'd3';
import type { DailyRecord } from '../types/oura.js';
import styles from './TimelineChart.module.css';

// ─────────────────────────────────────────────────────────────────────────────

interface Props {
  data: DailyRecord[];
  allData: DailyRecord[];
  dateRange: [string, string];
  onRangeChange: (range: [string, string]) => void;
}

interface SeriesConfig {
  key: keyof DailyRecord;
  label: string;
  color: string;
  yAxis: 'left' | 'right';
  active: boolean;
}

const MARGIN = { top: 20, right: 60, bottom: 80, left: 48 };
const BRUSH_H = 60;

// ─────────────────────────────────────────────────────────────────────────────

export function TimelineChart({ data, allData, dateRange, onRangeChange }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mainRef      = useRef<SVGSVGElement>(null);
  const brushRef     = useRef<SVGSVGElement>(null);
  const [lagMode, setLagMode]   = useState(false);
  const [width, setWidth]       = useState(800);

  const [series, setSeries] = useState<SeriesConfig[]>([
    { key: 'sleep_score',    label: 'Sleep',     color: 'var(--c-sleep)',     yAxis: 'left',  active: true },
    { key: 'readiness_score',label: 'Readiness', color: 'var(--c-readiness)', yAxis: 'left',  active: true },
    { key: 'average_hrv',    label: 'HRV (ms)',  color: 'var(--c-hrv)',       yAxis: 'right', active: true },
    { key: 'activity_score', label: 'Activity',  color: 'var(--c-activity)',  yAxis: 'left',  active: false },
  ]);

  // Responsive width
  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver(entries => {
      setWidth(entries[0].contentRect.width || 800);
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  // ─────────────────────────────────────────────────────────────────────────
  // Build lag-shifted dataset: shift readiness values back by 1 day so they
  // visually align with the sleep score that caused them.
  const effectiveData = lagMode
    ? data.map((d, i) => ({
        ...d,
        readiness_score: i > 0 ? data[i - 1].readiness_score : null,
      }))
    : data;

  const drawMain = useCallback(() => {
    if (!mainRef.current || effectiveData.length === 0) return;

    const h    = 340;
    const W    = width;
    const iW   = W - MARGIN.left - MARGIN.right;
    const iH   = h - MARGIN.top - MARGIN.bottom;

    const svg = d3.select(mainRef.current);
    svg.selectAll('*').remove();
    svg.attr('width', W).attr('height', h);

    const g = svg.append('g').attr('transform', `translate(${MARGIN.left},${MARGIN.top})`);

    const parsedDates = effectiveData.map(d => new Date(d.date + 'T12:00:00'));

    const xScale = d3.scaleTime()
      .domain(d3.extent(parsedDates) as [Date, Date])
      .range([0, iW]);

    const yLeft  = d3.scaleLinear().domain([30, 105]).range([iH, 0]);
    const yRight = d3.scaleLinear().domain([10, 90]).range([iH, 0]);

    // ── Grid ─────────────────────────────────────────────────────────────────
    g.append('g')
      .attr('class', 'grid')
      .call(
        d3.axisLeft(yLeft)
          .tickSize(-iW)
          .tickFormat(() => '')
          .ticks(5)
      )
      .call(sel => sel.select('.domain').remove())
      .call(sel => sel.selectAll('line')
        .attr('stroke', 'var(--panel-border)')
        .attr('stroke-dasharray', '3,4')
        .attr('opacity', 0.5)
      );

    // ── Score band annotations (poor / good thresholds) ───────────────────
    [[70, 'rgba(252,92,101,0.07)', 30], [85, 'rgba(0,212,170,0.06)', 70]].forEach(
      ([threshold, fill, low]) => {
        g.append('rect')
          .attr('x', 0).attr('width', iW)
          .attr('y', yLeft(threshold as number))
          .attr('height', yLeft(low as number) - yLeft(threshold as number))
          .attr('fill', fill as string);
      }
    );

    // ── Axes ─────────────────────────────────────────────────────────────────
    g.append('g')
      .attr('transform', `translate(0,${iH})`)
      .call(d3.axisBottom(xScale).ticks(d3.timeMonth.every(1)).tickFormat(d =>
        (d as Date).toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
      ))
      .call(sel => {
        sel.select('.domain').attr('stroke', 'var(--panel-border)');
        sel.selectAll('text')
          .attr('fill', 'var(--text-muted)')
          .attr('font-size', '10px')
          .attr('font-family', 'Liberation Serif, Georgia, serif');
        sel.selectAll('line').attr('stroke', 'var(--panel-border)');
      });

    g.append('g')
      .call(d3.axisLeft(yLeft).ticks(5).tickFormat(d => String(d)))
      .call(sel => {
        sel.select('.domain').attr('stroke', 'var(--panel-border)');
        sel.selectAll('text')
          .attr('fill', 'var(--text-muted)')
          .attr('font-size', '10px')
          .attr('font-family', 'Liberation Serif, Georgia, serif');
        sel.selectAll('line').attr('stroke', 'var(--panel-border)');
      });

    g.append('g')
      .attr('transform', `translate(${iW},0)`)
      .call(d3.axisRight(yRight).ticks(5).tickFormat(d => `${d}ms`))
      .call(sel => {
        sel.select('.domain').attr('stroke', 'var(--panel-border)');
        sel.selectAll('text')
          .attr('fill', 'var(--text-muted)')
          .attr('font-size', '10px')
          .attr('font-family', 'Liberation Serif, Georgia, serif');
        sel.selectAll('line').attr('stroke', 'var(--panel-border)');
      });

    // ── Poor-sleep shaded regions ─────────────────────────────────────────────
    // Identify consecutive runs of sleep_score < 70
    let runStart: Date | null = null;
    effectiveData.forEach((d, i) => {
      const poor = (d.sleep_score ?? 100) < 70;
      const date = parsedDates[i];
      if (poor && !runStart) {
        runStart = date;
      } else if (!poor && runStart) {
        g.append('rect')
          .attr('x', xScale(runStart))
          .attr('width', Math.max(2, xScale(date) - xScale(runStart)))
          .attr('y', 0)
          .attr('height', iH)
          .attr('fill', 'rgba(252,92,101,0.06)')
          .attr('pointer-events', 'none');
        runStart = null;
      }
    });
    if (runStart) {
      g.append('rect')
        .attr('x', xScale(runStart))
        .attr('width', iW - xScale(runStart))
        .attr('y', 0).attr('height', iH)
        .attr('fill', 'rgba(252,92,101,0.06)')
        .attr('pointer-events', 'none');
    }

    // ── Lines ────────────────────────────────────────────────────────────────
    const activeSeries = series.filter(s => s.active);

    activeSeries.forEach(s => {
      const yScale = s.yAxis === 'left' ? yLeft : yRight;

      const lineGen = d3.line<DailyRecord>()
        .defined(d => (d[s.key] as number | null) != null)
        .x((_, i) => xScale(parsedDates[i]))
        .y(d => yScale(d[s.key] as number))
        .curve(d3.curveCatmullRom.alpha(0.5));

      // Soft shadow line for depth
      g.append('path')
        .datum(effectiveData)
        .attr('fill', 'none')
        .attr('stroke', s.color)
        .attr('stroke-width', 4)
        .attr('opacity', 0.12)
        .attr('d', lineGen);

      // Main line
      g.append('path')
        .datum(effectiveData)
        .attr('fill', 'none')
        .attr('stroke', s.color)
        .attr('stroke-width', 1.8)
        .attr('opacity', 0.9)
        .attr('d', lineGen);
    });

    // ── Lag-mode annotation arrow ─────────────────────────────────────────────
    if (lagMode) {
      g.append('text')
        .attr('x', 8)
        .attr('y', 16)
        .attr('fill', 'var(--c-readiness)')
        .attr('font-size', '10px')
        .attr('font-family', 'Liberation Serif, Georgia, serif')
        .attr('opacity', 0.8)
        .text('← Readiness shifted -1 day (lag mode)');
    }

    // ── Hover crosshair + tooltip ─────────────────────────────────────────────
    const bisect = d3.bisector((d: DailyRecord) => new Date(d.date + 'T12:00:00')).left;

    const focus = g.append('g').attr('display', 'none');
    focus.append('line')
      .attr('class', 'cross-v')
      .attr('stroke', 'var(--text-faint)')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '4,3')
      .attr('y1', 0).attr('y2', iH);

    activeSeries.forEach(s => {
      focus.append('circle')
        .attr('class', `dot-${String(s.key)}`)
        .attr('r', 4)
        .attr('fill', s.color)
        .attr('stroke', 'var(--canvas)')
        .attr('stroke-width', 1.5);
    });

    const hoverRect = g.append('rect')
      .attr('width', iW).attr('height', iH)
      .attr('fill', 'none')
      .attr('pointer-events', 'all');

    const tooltip = d3.select(mainRef.current.parentNode as Element)
      .select('.timeline-tooltip') as d3.Selection<HTMLDivElement, unknown, null, undefined>;

    hoverRect
      .on('mousemove', function (event: MouseEvent) {
        const [mx] = d3.pointer(event, this);
        const x0 = xScale.invert(mx);
        const idx = Math.max(0, Math.min(effectiveData.length - 1, bisect(effectiveData, x0, 1)));
        const d   = effectiveData[idx];

        focus.attr('display', null);
        focus.select('.cross-v').attr('x1', xScale(parsedDates[idx])).attr('x2', xScale(parsedDates[idx]));

        activeSeries.forEach(s => {
          const val = d[s.key] as number | null;
          if (val != null) {
            const yScale = s.yAxis === 'left' ? yLeft : yRight;
            focus.select(`.dot-${String(s.key)}`)
              .attr('cx', xScale(parsedDates[idx]))
              .attr('cy', yScale(val));
          }
        });

        const fmt = new Date(d.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        const html = `
          <div class="tl-date">${fmt}</div>
          ${activeSeries.map(s => {
            const val = d[s.key] as number | null;
            const unit = s.yAxis === 'right' ? ' ms' : '';
            return `<div class="tl-row">
              <span class="tl-dot" style="background:${s.color}"></span>
              <span>${s.label}</span>
              <span class="tl-val">${val != null ? val + unit : '—'}</span>
            </div>`;
          }).join('')}
        `;
        tooltip
          .html(html)
          .style('display', 'block')
          .style('left', `${mx + MARGIN.left + 16}px`)
          .style('top', `${MARGIN.top + 8}px`);
      })
      .on('mouseleave', () => {
        focus.attr('display', 'none');
        tooltip.style('display', 'none');
      });

  }, [effectiveData, series, lagMode, width]);

  // ─────────────────────────────────────────────────────────────────────────
  // Brush chart (overview)
  const drawBrush = useCallback(() => {
    if (!brushRef.current || allData.length === 0) return;

    const W  = width;
    const iW = W - MARGIN.left - MARGIN.right;
    const iH = BRUSH_H - 16 - 20;

    const svg = d3.select(brushRef.current);
    svg.selectAll('*').remove();
    svg.attr('width', W).attr('height', BRUSH_H);

    const g = svg.append('g').attr('transform', `translate(${MARGIN.left},16)`);

    const parsedDates = allData.map(d => new Date(d.date + 'T12:00:00'));
    const xScale = d3.scaleTime()
      .domain(d3.extent(parsedDates) as [Date, Date])
      .range([0, iW]);
    const yScale = d3.scaleLinear()
      .domain([30, 105])
      .range([iH, 0]);

    // Sleep score sparkline
    const lineGen = d3.line<DailyRecord>()
      .defined(d => d.sleep_score != null)
      .x((_, i) => xScale(parsedDates[i]))
      .y(d => yScale(d.sleep_score ?? 0))
      .curve(d3.curveCatmullRom.alpha(0.5));

    g.append('path')
      .datum(allData)
      .attr('fill', 'none')
      .attr('stroke', 'var(--c-sleep)')
      .attr('stroke-width', 1.2)
      .attr('opacity', 0.5)
      .attr('d', lineGen);

    // Brush
    const brush = d3.brushX()
      .extent([[0, 0], [iW, iH]])
      .on('end', (event: d3.D3BrushEvent<unknown>) => {
        if (!event.selection) return;
        const [x0, x1] = event.selection as [number, number];
        const d0 = xScale.invert(x0).toISOString().slice(0, 10);
        const d1 = xScale.invert(x1).toISOString().slice(0, 10);
        onRangeChange([d0, d1]);
      });

    const brushG = g.append('g').call(brush);

    // Set initial brush to current dateRange
    if (dateRange[0] && dateRange[1]) {
      const x0 = xScale(new Date(dateRange[0] + 'T12:00:00'));
      const x1 = xScale(new Date(dateRange[1] + 'T12:00:00'));
      brushG.call(brush.move, [x0, x1]);
    }

    // Style brush
    brushG.select('.selection')
      .attr('fill', 'var(--primary-dim)')
      .attr('stroke', 'var(--primary)')
      .attr('stroke-width', 1);

    brushG.selectAll('.handle')
      .attr('fill', 'var(--primary)')
      .attr('opacity', 0.8);

    // x-axis labels
    g.append('g')
      .attr('transform', `translate(0,${iH})`)
      .call(d3.axisBottom(xScale).ticks(d3.timeMonth.every(3)).tickFormat(d =>
        (d as Date).toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
      ))
      .call(sel => {
        sel.select('.domain').remove();
        sel.selectAll('text')
          .attr('fill', 'var(--text-faint)')
          .attr('font-size', '9px')
          .attr('font-family', 'Liberation Serif, Georgia, serif');
        sel.selectAll('line').attr('stroke', 'var(--text-faint)');
      });

  }, [allData, dateRange, onRangeChange, width]);

  useEffect(() => { drawMain(); }, [drawMain]);
  useEffect(() => { drawBrush(); }, [drawBrush]);

  const toggleSeries = (key: string) => {
    setSeries(prev => prev.map(s => s.key === key ? { ...s, active: !s.active } : s));
  };

  return (
    <div className={styles.wrapper} ref={containerRef}>
      <div className={styles.controls}>
        <div className={styles.seriesToggles}>
          {series.map(s => (
            <button
              key={String(s.key)}
              className={`${styles.toggle} ${s.active ? styles.toggleActive : ''}`}
              style={s.active ? { '--toggle-color': s.color } as React.CSSProperties : {}}
              onClick={() => toggleSeries(String(s.key))}
            >
              <span className={styles.toggleDot} style={{ background: s.active ? s.color : 'var(--text-faint)' }} />
              {s.label}
            </button>
          ))}
        </div>

        <button
          className={`${styles.lagBtn} ${lagMode ? styles.lagActive : ''}`}
          onClick={() => setLagMode(v => !v)}
          title="Shift readiness line back 1 day to show how last night's sleep predicts today's stress"
        >
          {lagMode ? '← Lag ON' : '← Lag OFF'}
          <span className={styles.lagHint}>sleep → next-day readiness</span>
        </button>
      </div>

      <div className={styles.chartArea} style={{ position: 'relative' }}>
        <svg ref={mainRef} />
        {/* Tooltip portal — positioned relative to chartArea */}
        <div className={`timeline-tooltip ${styles.tooltip}`} style={{ display: 'none' }} />
      </div>

      <div className={styles.brushLabel}>Drag to zoom · All {allData.length} days</div>
      <svg ref={brushRef} />
    </div>
  );
}
