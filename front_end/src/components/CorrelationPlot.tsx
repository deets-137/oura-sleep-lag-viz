// oura/front_end/src/components/CorrelationPlot.tsx
// Scatter plot: sleep score (night N) vs next-day readiness (day N+1).
// Each dot colored by HRV — shows how recovery quality mediates the cycle.
// Includes OLS regression line and Pearson R² annotation.
// Imports: d3, DailyRecord | Exports: CorrelationPlot

import { useRef, useEffect, useState } from 'react';
import * as d3 from 'd3';
import type { DailyRecord } from '../types/oura.js';
import styles from './CorrelationPlot.module.css';

// ─────────────────────────────────────────────────────────────────────────────

interface Props {
  data: DailyRecord[];
  corrR: number;
}

interface Point {
  date: string;
  x: number;   // sleep_score
  y: number;   // next_day_readiness
  hrv: number | null;
}

const W = 440;
const H = 360;
const M = { top: 24, right: 24, bottom: 52, left: 52 };

// ─────────────────────────────────────────────────────────────────────────────

export function CorrelationPlot({ data, corrR }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; pt: Point } | null>(null);

  useEffect(() => {
    if (!svgRef.current) return;

    const points: Point[] = data
      .filter(d => d.sleep_score != null && d.next_day_readiness != null)
      .map(d => ({
        date: d.date,
        x:    d.sleep_score!,
        y:    d.next_day_readiness!,
        hrv:  d.average_hrv,
      }));

    if (points.length === 0) return;

    const iW = W - M.left - M.right;
    const iH = H - M.top  - M.bottom;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const g = svg.append('g').attr('transform', `translate(${M.left},${M.top})`);

    // ── Scales ────────────────────────────────────────────────────────────────
    const xDomain = [
      Math.max(30, (d3.min(points, d => d.x) ?? 40) - 5),
      Math.min(100, (d3.max(points, d => d.x) ?? 100) + 5),
    ];
    const yDomain = [
      Math.max(30, (d3.min(points, d => d.y) ?? 40) - 5),
      Math.min(100, (d3.max(points, d => d.y) ?? 100) + 5),
    ];

    const xScale = d3.scaleLinear().domain(xDomain).range([0, iW]);
    const yScale = d3.scaleLinear().domain(yDomain).range([iH, 0]);

    const hrvExtent = d3.extent(points.filter(p => p.hrv != null).map(p => p.hrv!)) as [number, number];
    const colorScale = d3.scaleSequential()
      .domain(hrvExtent)
      .interpolator(d3.interpolateRgb('var(--c-bad)', 'var(--c-hrv)'));

    // ── Grid ─────────────────────────────────────────────────────────────────
    g.append('g')
      .call(d3.axisLeft(yScale).tickSize(-iW).tickFormat(() => '').ticks(5))
      .call(sel => {
        sel.select('.domain').remove();
        sel.selectAll('line').attr('stroke', 'var(--panel-border)').attr('stroke-dasharray', '3,4').attr('opacity', 0.5);
      });

    g.append('g')
      .attr('transform', `translate(0,${iH})`)
      .call(d3.axisBottom(xScale).tickSize(-iH).tickFormat(() => '').ticks(5))
      .call(sel => {
        sel.select('.domain').remove();
        sel.selectAll('line').attr('stroke', 'var(--panel-border)').attr('stroke-dasharray', '3,4').attr('opacity', 0.5);
      });

    // ── Axes ─────────────────────────────────────────────────────────────────
    g.append('g')
      .attr('transform', `translate(0,${iH})`)
      .call(d3.axisBottom(xScale).ticks(6))
      .call(sel => {
        sel.select('.domain').attr('stroke', 'var(--panel-border)');
        sel.selectAll('text').attr('fill', 'var(--text-muted)').attr('font-size', '10px').attr('font-family', 'Liberation Serif, Georgia, serif');
        sel.selectAll('line').attr('stroke', 'var(--panel-border)');
      });

    g.append('g')
      .call(d3.axisLeft(yScale).ticks(5))
      .call(sel => {
        sel.select('.domain').attr('stroke', 'var(--panel-border)');
        sel.selectAll('text').attr('fill', 'var(--text-muted)').attr('font-size', '10px').attr('font-family', 'Liberation Serif, Georgia, serif');
        sel.selectAll('line').attr('stroke', 'var(--panel-border)');
      });

    // Axis labels
    g.append('text')
      .attr('x', iW / 2).attr('y', iH + 40)
      .attr('text-anchor', 'middle')
      .attr('fill', 'var(--text-muted)')
      .attr('font-size', '11px')
      .attr('font-family', 'Liberation Serif, Georgia, serif')
      .text('Sleep Score (night N)');

    g.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('x', -iH / 2).attr('y', -38)
      .attr('text-anchor', 'middle')
      .attr('fill', 'var(--text-muted)')
      .attr('font-size', '11px')
      .attr('font-family', 'Liberation Serif, Georgia, serif')
      .text('Readiness Score (day N+1)');

    // ── OLS regression line ───────────────────────────────────────────────────
    const n  = points.length;
    const mx = points.reduce((s, p) => s + p.x, 0) / n;
    const my = points.reduce((s, p) => s + p.y, 0) / n;
    let num = 0, den = 0;
    points.forEach(p => { num += (p.x - mx) * (p.y - my); den += (p.x - mx) ** 2; });
    const slope = den === 0 ? 0 : num / den;
    const intercept = my - slope * mx;

    const [x0, x1] = xDomain;
    const [ry0, ry1] = [slope * x0 + intercept, slope * x1 + intercept];

    // Regression band (±1σ approximation)
    g.append('path')
      .attr('d', `M${xScale(x0)},${yScale(ry0)} L${xScale(x1)},${yScale(ry1)}`)
      .attr('stroke', 'var(--c-readiness)')
      .attr('stroke-width', 1.5)
      .attr('stroke-dasharray', '6,4')
      .attr('opacity', 0.5)
      .attr('fill', 'none');

    // ── Scatter dots ─────────────────────────────────────────────────────────
    g.selectAll('.dot')
      .data(points)
      .join('circle')
      .attr('class', 'dot')
      .attr('cx', d => xScale(d.x))
      .attr('cy', d => yScale(d.y))
      .attr('r', 4.5)
      .attr('fill', d => d.hrv != null ? colorScale(d.hrv) : 'var(--text-faint)')
      .attr('stroke', 'var(--canvas)')
      .attr('stroke-width', 0.8)
      .attr('opacity', 0.82)
      .attr('cursor', 'pointer')
      .on('mousemove', function (event: MouseEvent, d: Point) {
        d3.select(this).attr('r', 7).attr('opacity', 1);
        const [mx, my] = d3.pointer(event, svgRef.current!);
        setTooltip({ x: mx, y: my, pt: d });
      })
      .on('mouseleave', function () {
        d3.select(this).attr('r', 4.5).attr('opacity', 0.82);
        setTooltip(null);
      });

    // ── R² annotation ─────────────────────────────────────────────────────────
    const rLabel = corrR >= 0
      ? `r = +${corrR.toFixed(3)}`
      : `r = ${corrR.toFixed(3)}`;

    g.append('text')
      .attr('x', iW - 4).attr('y', 8)
      .attr('text-anchor', 'end')
      .attr('fill', 'var(--c-readiness)')
      .attr('font-size', '11px')
      .attr('font-family', 'Liberation Serif, Georgia, serif')
      .attr('opacity', 0.85)
      .text(rLabel);

    g.append('text')
      .attr('x', iW - 4).attr('y', 22)
      .attr('text-anchor', 'end')
      .attr('fill', 'var(--text-faint)')
      .attr('font-size', '10px')
      .attr('font-family', 'Liberation Serif, Georgia, serif')
      .text(`n = ${n}`);

    // ── HRV color legend ──────────────────────────────────────────────────────
    const legendW = 80, legendH = 8;
    const lx = iW - legendW, ly = iH + 36;

    const defs = svg.append('defs');
    const grad = defs.append('linearGradient').attr('id', 'hrv-grad');
    grad.append('stop').attr('offset', '0%').attr('stop-color', 'var(--c-bad)');
    grad.append('stop').attr('offset', '100%').attr('stop-color', 'var(--c-hrv)');

    g.append('rect')
      .attr('x', lx).attr('y', ly)
      .attr('width', legendW).attr('height', legendH)
      .attr('rx', 3)
      .attr('fill', 'url(#hrv-grad)');

    g.append('text').attr('x', lx).attr('y', ly - 3)
      .attr('fill', 'var(--text-faint)').attr('font-size', '8px').attr('font-family', 'Liberation Serif, Georgia, serif')
      .text(`${Math.round(hrvExtent[0])} ms`);

    g.append('text').attr('x', lx + legendW).attr('y', ly - 3)
      .attr('fill', 'var(--text-faint)').attr('font-size', '8px').attr('font-family', 'Liberation Serif, Georgia, serif')
      .attr('text-anchor', 'end')
      .text(`${Math.round(hrvExtent[1])} ms HRV`);

  }, [data, corrR]);

  // ─────────────────────────────────────────────────────────────────────────
  const fmt = (s: string) => new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  return (
    <div className={styles.wrapper}>
      <svg ref={svgRef} width={W} height={H} viewBox={`0 0 ${W} ${H}`} className={styles.svg} />
      {tooltip && (
        <div className={styles.tooltip} style={{ left: tooltip.x + 12, top: tooltip.y - 60 }}>
          <div className={styles.tooltipDate}>{fmt(tooltip.pt.date)}</div>
          <div className={styles.tooltipRow}>
            <span className={styles.dot} style={{ background: 'var(--c-sleep)' }} />
            Sleep <span className={styles.val}>{tooltip.pt.x}</span>
          </div>
          <div className={styles.tooltipRow}>
            <span className={styles.dot} style={{ background: 'var(--c-readiness)' }} />
            Next-day readiness <span className={styles.val}>{tooltip.pt.y}</span>
          </div>
          {tooltip.pt.hrv != null && (
            <div className={styles.tooltipRow}>
              <span className={styles.dot} style={{ background: 'var(--c-hrv)' }} />
              HRV <span className={styles.val}>{tooltip.pt.hrv} ms</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
