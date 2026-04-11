#!/usr/bin/env python3
"""
Convert Oura CSV export to a SQLite database with sleep, readiness, and activity tables.
Also exposes insert_sleep_sessions() for ingesting API data into sleep_sessions.

Usage: python csv_to_sql.py [--csv PATH] [--db PATH]
"""

import argparse
import glob
import os
import sqlite3

import pandas as pd

# ---------------------------------------------------------------------------
# Column mappings: CSV header -> (table, sql_column)
# Strip whitespace from CSV headers before lookup.
# ---------------------------------------------------------------------------

SLEEP_MAP = {
    "Bedtime Start":         "bedtime_start",
    "Bedtime End":           "bedtime_end",
    "Total Bedtime":         "total_bedtime",
    "Total Sleep Duration":  "total_sleep_duration",
    "Awake Time":            "awake_time",
    "Rest Time":             "rest_time",
    "Light Sleep Duration":  "light_sleep_duration",
    "Deep Sleep Duration":   "deep_sleep_duration",
    "REM Sleep Duration":    "rem_sleep_duration",
    "Sleep Efficiency":      "sleep_efficiency",
    "Sleep Latency":         "sleep_latency",
    "Restless Sleep":        "restless_sleep",
    "Respiratory Rate":      "respiratory_rate",
    "Average HRV":           "average_hrv",
    "Sleep Timing":          "sleep_timing",
    "Sleep Score":           "sleep_score",
    "Total Sleep Score":     "total_sleep_score",
    "Deep Sleep Score":      "deep_sleep_score",
    "REM Sleep Score":       "rem_sleep_score",
    "Restfulness Score":     "restfulness_score",
    "Sleep Efficiency Score":"sleep_efficiency_score",
    "Sleep Latency Score":   "sleep_latency_score",
    "Sleep Balance Score":   "sleep_balance_score",
    "Sleep Timin Score":     "sleep_timing_score",   # typo preserved from source
    "Previous Night Score":  "previous_night_score",
}

READINESS_MAP = {
    "Readiness Score":             "readiness_score",
    "Recovery Index Score":        "recovery_index_score",
    "HRV Balance Score":           "hrv_balance_score",
    "Resting Heart Rate Score":    "resting_heart_rate_score",
    "Average Resting Heart Rate":  "average_resting_heart_rate",
    "Lowest Resting Heart Rate":   "lowest_resting_heart_rate",
    "Temperature Score":           "temperature_score",
    "Temperature Trend Deviation": "temperature_trend_deviation",
    "Temperature Deviation (°C)":  "temperature_deviation",
    "Previous Day Activity Score": "previous_day_activity_score",
    "Previous Night Score":        "previous_night_score",
}

ACTIVITY_MAP = {
    "Activity Score":              "activity_score",
    "Steps":                       "steps",
    "Total Burn":                  "total_burn",
    "Activity Burn":               "activity_burn",
    "Average MET":                 "average_met",
    "Equivalent Walking Distance": "equivalent_walking_distance",
    "Inactive Time":               "inactive_time",
    "Low Activity Time":           "low_activity_time",
    "Medium Activity Time":        "medium_activity_time",
    "High Activity Time":          "high_activity_time",
    "Non-wear Time":               "non_wear_time",
    "Long Periods of Inactivity":  "long_periods_of_inactivity",
    "Activity Balance Score":      "activity_balance_score",
    "Meet Daily Targets Score":    "meet_daily_targets_score",
    "Move Every Hour Score":       "move_every_hour_score",
    "Stay Active Score":           "stay_active_score",
    "Training Frequency Score":    "training_frequency_score",
    "Training Volume Score":       "training_volume_score",
}


def find_csv(data_dir: str) -> str:
    matches = glob.glob(os.path.join(data_dir, "*.csv"))
    if not matches:
        raise FileNotFoundError(f"No CSV files found in {data_dir}")
    if len(matches) > 1:
        print(f"Multiple CSVs found; using {matches[0]}")
    return matches[0]


def load_schema(schema_path: str) -> str:
    with open(schema_path) as f:
        return f.read()


def build_table(df: pd.DataFrame, col_map: dict) -> pd.DataFrame:
    available = {k: v for k, v in col_map.items() if k in df.columns}
    table = df[list(available.keys())].rename(columns=available).copy()
    table.insert(0, "date", df["date"])
    return table


def coerce_numeric(df: pd.DataFrame) -> pd.DataFrame:
    """Replace 'None' strings with NaN and downcast to numeric where possible."""
    df = df.replace("None", pd.NA)
    for col in df.columns:
        if col in ("date", "bedtime_start", "bedtime_end"):
            continue
        converted = pd.to_numeric(df[col], errors="coerce")
        # Only apply numeric coercion if the column actually has numeric data
        if converted.notna().sum() > 0 or df[col].isna().all():
            df[col] = converted
    return df


# Fields the API returns that we store, in column order.
SESSION_FIELDS = [
    "id",
    "date",
    "session_type",
    "bedtime_start",
    "bedtime_end",
    "total_sleep_duration",
    "awake_time",
    "light_sleep_duration",
    "deep_sleep_duration",
    "rem_sleep_duration",
    "sleep_efficiency",
    "sleep_latency",
    "restless_sleep",
    "respiratory_rate",
    "average_hrv",
    "lowest_hrv",
    "average_heart_rate",
    "lowest_heart_rate",
]

# Maps Oura API response keys -> our column names where they differ.
API_KEY_MAP = {
    "type":                   "session_type",
    "contributors":           None,   # nested object, not stored flat
    "sleep_phase_5_min":      None,   # hypnogram string, not stored
    "heart_rate":             None,   # time-series object, not stored
    "hrv":                    None,   # time-series object, not stored
    "movement_30_sec":        None,   # time-series object, not stored
}


def _normalise_session(raw: dict) -> dict:
    """Flatten one Oura API sleep session dict into a row ready for INSERT."""
    row = {}
    for api_key, value in raw.items():
        col = API_KEY_MAP.get(api_key, api_key)  # remap or keep as-is
        if col is None:
            continue
        row[col] = value

    # Derive date from bedtime_start if the API didn't include it directly
    if "date" not in row and "bedtime_start" in row:
        row["date"] = row["bedtime_start"][:10]

    return {k: row.get(k) for k in SESSION_FIELDS}


def insert_sleep_sessions(sessions: list[dict], db_path: str) -> tuple[int, int]:
    """
    Insert API sleep session records into sleep_sessions using INSERT OR IGNORE.

    Args:
        sessions:  List of raw session dicts from the Oura API response
                   (the items inside data[]).
        db_path:   Path to the SQLite database.

    Returns:
        (inserted, skipped) counts.
    """
    if not sessions:
        return 0, 0

    rows = [_normalise_session(s) for s in sessions]
    placeholders = ", ".join(f":{f}" for f in SESSION_FIELDS)
    columns      = ", ".join(SESSION_FIELDS)
    sql = f"INSERT OR IGNORE INTO sleep_sessions ({columns}) VALUES ({placeholders})"

    conn = sqlite3.connect(db_path)
    try:
        conn.execute("PRAGMA foreign_keys = ON")
        before = conn.execute("SELECT COUNT(*) FROM sleep_sessions").fetchone()[0]
        conn.executemany(sql, rows)
        conn.commit()
        after = conn.execute("SELECT COUNT(*) FROM sleep_sessions").fetchone()[0]
    finally:
        conn.close()

    inserted = after - before
    skipped  = len(rows) - inserted
    return inserted, skipped


def main():
    repo_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    data_dir  = os.path.join(repo_root, "data")
    schema_path = os.path.join(repo_root, "schema.sql")
    default_db  = os.path.join(data_dir, "oura.db")

    parser = argparse.ArgumentParser(description="Convert Oura CSV to SQLite")
    parser.add_argument("--csv", default=None, help="Path to Oura CSV export")
    parser.add_argument("--db",  default=default_db, help="Output SQLite path")
    args = parser.parse_args()

    csv_path = args.csv or find_csv(data_dir)
    print(f"Reading  {csv_path}")

    df = pd.read_csv(csv_path)
    # Strip accidental whitespace from column headers
    df.columns = df.columns.str.strip()

    sleep_df     = coerce_numeric(build_table(df, SLEEP_MAP))
    readiness_df = coerce_numeric(build_table(df, READINESS_MAP))
    activity_df  = coerce_numeric(build_table(df, ACTIVITY_MAP))

    schema_sql = load_schema(schema_path)

    print(f"Writing  {args.db}")
    conn = sqlite3.connect(args.db)
    try:
        conn.executescript(schema_sql)

        sleep_df.to_sql("sleep",     conn, if_exists="replace", index=False)
        readiness_df.to_sql("readiness", conn, if_exists="replace", index=False)
        activity_df.to_sql("activity",   conn, if_exists="replace", index=False)

        conn.commit()

        for table in ("sleep", "readiness", "activity"):
            (count,) = conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()
            print(f"  {table:<12} {count} rows")
    finally:
        conn.close()

    print("Done.")


if __name__ == "__main__":
    main()
