import os
import sys
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from exclusions import is_excluded, is_off_scope  # noqa: E402
import csv
import json

def csv_to_list(filepath):
    if not os.path.exists(filepath):
        print(f"File not found: {filepath} — skipping")
        return []
    with open(filepath, newline='', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        return list(reader)

def main():
    os.makedirs("results", exist_ok=True)

    eu        = csv_to_list("results/ted_medical_devices_parsed.csv")
    # BUGFIX: this was reading the raw, un-enriched uk_medical_devices.csv,
    # so UK tenders never carried english_summary/what_they_want even when
    # uk_parser.py ran successfully. Use the parsed output instead.
    uk        = csv_to_list("results/uk_medical_devices_parsed.csv")
    scotland  = csv_to_list("results/scotland_medical_devices_parsed.csv")
    singapore = csv_to_list("results/singapore_market_intelligence.csv")
    worldbank = csv_to_list("results/worldbank_tenders_parsed.csv")

    # Tag each record with its source
    for r in eu:
        r["source"] = "EU"
    for r in uk:
        r["source"] = "UK"
    for r in scotland:
        r["source"] = "Scotland"
    for r in worldbank:
        r["source"] = "World Bank"
    for r in singapore:
        # Singapore data is historical awarded-contract intelligence, not an open
        # tender (see scripts/singapore_fetcher.py) — map onto the common fields
        # so it still renders, with deadline left blank.
        r["source"] = "Singapore"
        r["deadline"] = ""
        r["estimated_value_eur"] = r.get("awarded_value_eur", "")

    combined = eu + uk + scotland + worldbank + singapore

    # Keep only open, in-scope tenders.
    today = date.today().isoformat()
    before = len(combined)
    closed = [r for r in combined if (r.get("deadline") or "")[:10] and (r.get("deadline") or "")[:10] < today]
    combined = [r for r in combined if r not in closed]
    off = [r for r in combined if is_off_scope(r.get("original_title", "")) or is_excluded(title=r.get("original_title", ""))]
    combined = [r for r in combined if r not in off]
    print(f"Dropped {len(closed)} closed and {len(off)} off-scope tenders (of {before}).")

    # Sort by quality score descending, then by deadline ascending
    def sort_key(r):
        score = int(r.get("quality_score", 0) or 0)
        deadline = r.get("deadline", "") or "9999"
        return (-score, deadline)

    combined.sort(key=sort_key)

    output = {
        "generated": date.today().isoformat(),
        "total": len(combined),
        "tenders": combined
    }

    output_path = "results/tenders.json"
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    print(f"Done — {len(combined)} tenders written to {output_path}")
    print(f"  EU: {len(eu)} | UK: {len(uk)} | Scotland: {len(scotland)} | World Bank: {len(worldbank)} | Singapore: {len(singapore)}")

main()
