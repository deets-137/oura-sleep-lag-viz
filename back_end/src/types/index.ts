// oura/back_end/src/types/index.ts
// Shared TypeScript interfaces for the Oura API server.
// Exports: DailyRecord, DateRange, Insights, PoorCycleEvent, WeekSummary

// ─────────────────────────────────────────────────────────────────────────────

export interface DailyRecord {
  date: string;
  // sleep
  sleep_score: number | null;
  average_hrv: number | null;
  total_sleep_hours: number | null;
  deep_sleep_hours: number | null;
  rem_sleep_hours: number | null;
  light_sleep_hours: number | null;
  sleep_efficiency: number | null;
  sleep_latency: number | null;
  restless_sleep: number | null;
  respiratory_rate: number | null;
  bedtime_start: string | null;
  bedtime_end: string | null;
  // readiness
  readiness_score: number | null;
  recovery_index_score: number | null;
  hrv_balance_score: number | null;
  average_resting_heart_rate: number | null;
  lowest_resting_heart_rate: number | null;
  temperature_deviation: number | null;
  // activity
  activity_score: number | null;
  steps: number | null;
  total_burn: number | null;
  inactive_time: number | null;
  high_activity_time: number | null;
  medium_activity_time: number | null;
  low_activity_time: number | null;
  // computed cross-day (window functions)
  next_day_readiness: number | null;
  prev_night_sleep: number | null;
  prev_night_hrv: number | null;
}

export interface DateRange {
  min: string;
  max: string;
}

export interface PoorCycleEvent {
  start: string;
  end: string;
  days: number;
  avgSleep: number;
  avgReadiness: number;
}

export interface WeekSummary {
  start: string;
  end: string;
  avgSleep: number;
  avgReadiness: number;
  avgHRV: number;
}

export interface Insights {
  avgSleepScore: number;
  avgReadinessScore: number;
  avgHRV: number;
  sleepReadinessCorr: number;
  poorCycleEvents: PoorCycleEvent[];
  bestWeek: WeekSummary | null;
  worstWeek: WeekSummary | null;
  hrvTrend: number;
  sleepArchitecture: {
    deepPct: number;
    remPct: number;
    lightPct: number;
  };
  longestPoorStreak: number;
  currentStreak: number;
  avgBedtimeMinutesAfterMidnight: number;
  totalDays: number;
}
