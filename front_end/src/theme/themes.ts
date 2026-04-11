// oura/front_end/src/theme/themes.ts
// Theme definitions for the Oura visualization app.
// Applied via data-theme attribute on <html>; CSS variables consumed globally.

import type { ThemeName } from '../types/oura.js';

export interface ThemeDefinition {
  label: string;
  vars: Record<string, string>;
}

export const themes: Record<ThemeName, ThemeDefinition> = {
  abyss: {
    label: 'Abyss',
    vars: {
      '--canvas':           '#07091a',
      '--canvas-alt':       '#0c0f24',
      '--text':             '#e2dff5',
      '--text-muted':       '#7b78a8',
      '--text-faint':       '#3d3a5e',
      '--primary':          '#7c6af0',
      '--primary-dim':      'rgba(124,106,240,0.15)',
      '--primary-glow':     'rgba(124,106,240,0.35)',
      '--panel-border':     'rgba(124,106,240,0.18)',
      '--card-bg':          'rgba(12,14,35,0.82)',
      '--card-bg-hover':    'rgba(20,24,55,0.92)',
      '--dots':             'rgba(124,106,240,0.06)',
      // data colours
      '--c-sleep':          '#7c6af0',
      '--c-readiness':      '#4ecdc4',
      '--c-hrv':            '#a8e6cf',
      '--c-activity':       '#f7971e',
      '--c-good':           '#00d4aa',
      '--c-warn':           '#f7b731',
      '--c-bad':            '#fc5c65',
      '--c-deep':           '#5b8dee',
      '--c-rem':            '#a29bfe',
      '--c-light':          '#74b9ff',
    },
  },
  stellar: {
    label: 'Stellar',
    vars: {
      '--canvas':           '#080d1f',
      '--canvas-alt':       '#0d1530',
      '--text':             '#dde8ff',
      '--text-muted':       '#6a84c0',
      '--text-faint':       '#2e3f70',
      '--primary':          '#4a90e2',
      '--primary-dim':      'rgba(74,144,226,0.15)',
      '--primary-glow':     'rgba(74,144,226,0.35)',
      '--panel-border':     'rgba(74,144,226,0.2)',
      '--card-bg':          'rgba(10,16,40,0.82)',
      '--card-bg-hover':    'rgba(18,28,65,0.92)',
      '--dots':             'rgba(74,144,226,0.06)',
      '--c-sleep':          '#4a90e2',
      '--c-readiness':      '#50fa7b',
      '--c-hrv':            '#8be9fd',
      '--c-activity':       '#ffb86c',
      '--c-good':           '#50fa7b',
      '--c-warn':           '#f1fa8c',
      '--c-bad':            '#ff5555',
      '--c-deep':           '#bd93f9',
      '--c-rem':            '#ff79c6',
      '--c-light':          '#8be9fd',
    },
  },
  dawn: {
    label: 'Dawn',
    vars: {
      '--canvas':           '#f5f0eb',
      '--canvas-alt':       '#ede6de',
      '--text':             '#2c1f14',
      '--text-muted':       '#7a6050',
      '--text-faint':       '#c4b4a4',
      '--primary':          '#c0392b',
      '--primary-dim':      'rgba(192,57,43,0.1)',
      '--primary-glow':     'rgba(192,57,43,0.3)',
      '--panel-border':     'rgba(192,57,43,0.2)',
      '--card-bg':          'rgba(255,248,240,0.88)',
      '--card-bg-hover':    'rgba(255,242,228,0.96)',
      '--dots':             'rgba(192,57,43,0.06)',
      '--c-sleep':          '#8e44ad',
      '--c-readiness':      '#16a085',
      '--c-hrv':            '#27ae60',
      '--c-activity':       '#d35400',
      '--c-good':           '#27ae60',
      '--c-warn':           '#f39c12',
      '--c-bad':            '#c0392b',
      '--c-deep':           '#2980b9',
      '--c-rem':            '#8e44ad',
      '--c-light':          '#3498db',
    },
  },
  forest: {
    label: 'Forest',
    vars: {
      '--canvas':           '#0a110a',
      '--canvas-alt':       '#0f1a0f',
      '--text':             '#d4edda',
      '--text-muted':       '#6a9e72',
      '--text-faint':       '#2d4a30',
      '--primary':          '#56ab2f',
      '--primary-dim':      'rgba(86,171,47,0.15)',
      '--primary-glow':     'rgba(86,171,47,0.35)',
      '--panel-border':     'rgba(86,171,47,0.2)',
      '--card-bg':          'rgba(10,22,10,0.85)',
      '--card-bg-hover':    'rgba(16,34,16,0.92)',
      '--dots':             'rgba(86,171,47,0.06)',
      '--c-sleep':          '#56ab2f',
      '--c-readiness':      '#4ecdc4',
      '--c-hrv':            '#a8e6cf',
      '--c-activity':       '#f7971e',
      '--c-good':           '#00d4aa',
      '--c-warn':           '#f7b731',
      '--c-bad':            '#fc5c65',
      '--c-deep':           '#1abc9c',
      '--c-rem':            '#a29bfe',
      '--c-light':          '#74b9ff',
    },
  },
};

export function applyTheme(name: ThemeName): void {
  const root = document.documentElement;
  root.dataset.theme = name;
  const def = themes[name];
  for (const [k, v] of Object.entries(def.vars)) {
    root.style.setProperty(k, v);
  }
}
