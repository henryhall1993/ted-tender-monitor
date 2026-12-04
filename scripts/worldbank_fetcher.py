"""
World Bank fetcher — open bid notices for laboratory, diagnostic and medical
equipment in World Bank-financed projects.

Source: World Bank procurement notices API (public, no key needed)
  https://search.worldbank.org/api/v2/procnotices

Keeps notices that are:
  - goods (procurement_group GO)
  - an open call for bids or quotations (not awards, general notices or EOIs)
  - still open (deadline today or later, or no deadline given)
  - in scope (lab / diagnostic / medical equipment terms) and not excluded
    by scripts/exclusions.py (medical gas, suction, respiratory, anaesthesia)

Notices are already in English, so no AI parsing is needed: the summary,
"what they want" and eligibility fields are built from the notice text.

Output: results/worldbank_tenders_parsed.csv (same columns as the TED parsed CSV)
"""

import csv
import html
import os
import re
import sys
import time
from datetime import date, datetime

import requests

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from exclusions import is_excluded  # noqa: E402

API = "https://search.worldbank.org/api/v2/procnotices"
OUT = "results/worldbank_tenders_parsed.csv"
ROWS = 100
PAGES_PER_QUERY = 3

QUERIES = [
    "laboratory equipment",
    "laboratory",
    "diagnostic equipment",
    "medical equipment",
    "scientific equipment",
    "analyzer",
    "microscope",
    "spectrometer",
    "chromatography",
    "ultrasound",
    "biosafety cabinet",
    "PCR",
    "water quality testing",
]

OPEN_TYPES = {
    "invitation for bids",
    "request for bids",
    "request for quotations",
    "invitation for prequalification",
    "request for proposals",
}

# Description must mention at least one of these to count as in scope.
SCOPE_TERMS = [
    "laborator", "lab equipment", "lab ", "diagnostic", "medical equipment",
    "medical devices", "hospital equipment", "biomedical", "scientific",
    "analy", "microscop", "spectro", "chromatograph", "centrifug", "incubator",
    "autoclave", "biosafety", "freezer", "refrigerator for vaccine",
    "ultrasound", "x-ray", "imaging", "pcr", "sequencing", "genexpert",
    "hematology", "haematology", "biochemistry", "reagent", "test kit",
    "water quality", "soil testing", "metrology", "calibration",
]

# Equipment for a health project counts even without a lab term
# (e.g. "AMR equipment" under a health emergency project).
HEALTH_PROJECT_TERMS = ["health", "hospital", "disease", "pandemic", "epidemic", "one health", "nutrition"]

# Notices about these are not lab or medical instruments, whatever else they mention.
NOT_SCOPE_TERMS = [
    "film", "animation", "it equipment", "ict equipment", "server", "computer",
    "laptop", "software", "furniture", "vehicle", "motorcycle", "electricity",
    "solar", "generator", "civil works", "construction", "printing", "stationery",
    "office equipment", "network equipment", "audio", "video",
]

# Higher score for core lab/analytical instruments.
CORE_TERMS = [
    "laborator", "scientific", "analy", "microscop", "spectro",
    "chromatograph", "centrifug", "biosafety", "pcr", "sequencing",
    "ultrasound", "metrology", "water quality",
]
CONSUMABLE_TERMS = ["reagent", "consumable", "test kit", "rapid test", "medicines", "drugs"]

ELIGIBILITY_PATTERNS = [
    r"manufacturer'?s? authori[sz]ation[^.]{0,200}\.",
    r"qualification (?:requirements|criteria)[^.]{0,300}\.",
    r"bid security[^.]{0,200}\.",
    r"eligib[^.]{0,250}\.",
]

FIELDS = [
    "quality_score", "notice_id", "original_title", "buyer_name", "country",
    "deadline", "estimated_value_eur", "tender_url", "english_summary",
    "what_they_want", "eligibility_requirements", "evaluation_criteria",
    "language_detected",
]


def clean_text(raw):
    text = html.unescape(re.sub(r"<[^>]+>", " ", raw or ""))
    return re.sub(r"\s+", " ", text).strip()


def fetch(query, offset):
    params = {
        "format": "json", "rows": ROWS, "os": offset, "qterm": query,
        "srt": "submission_date", "order": "desc",
        "fl": ",".join([
            "id", "notice_type", "noticedate", "submission_deadline_date",
            "project_ctry_name", "project_name", "bid_reference_no",
            "bid_description", "procurement_group", "procurement_method_name",
            "contact_organization", "notice_text", "notice_lang_name",
        ]),
    }
    for attempt in range(3):
        try:
            r = requests.get(API, params=params, timeout=60)
            r.raise_for_status()
            data = r.json().get("procnotices", [])
            return data if isinstance(data, list) else list(data.values())
        except Exception as e:  # network hiccup: retry
            print(f"  retry {attempt + 1} for '{query}' @ {offset}: {e}")
            time.sleep(3)
    return []


def deadline_of(n):
    raw = n.get("submission_deadline_date") or ""
    return raw[:10]


def is_open(n, today):
    if (n.get("procurement_group") or "").upper() != "GO":
        return False
    if (n.get("notice_type") or "").strip().lower() not in OPEN_TYPES:
        return False
    d = deadline_of(n)
    if d:
        try:
            return datetime.strptime(d, "%Y-%m-%d").date() >= today
        except ValueError:
            return True
    # No deadline given: keep only if published in the last 60 days.
    try:
        published = datetime.strptime(n.get("noticedate", ""), "%d-%b-%Y").date()
        return (today - published).days <= 60
    except ValueError:
        return False


def in_scope(n):
    desc = (n.get("bid_description") or "").lower()
    project = (n.get("project_name") or "").lower()
    if any(t in desc for t in NOT_SCOPE_TERMS):
        return False
    if any(t in desc for t in SCOPE_TERMS):
        return True
    return "equipment" in desc and any(t in project for t in HEALTH_PROJECT_TERMS)


def score(n):
    desc = (n.get("bid_description") or "").lower()
    s = 2
    if any(t in desc for t in CORE_TERMS):
        s = 4
    elif any(t in desc for t in ["equipment", "devices", "instrument"]):
        s = 3
    if any(t in desc for t in CONSUMABLE_TERMS) and s < 4:
        s -= 1
    return max(s, 1)


def eligibility(text):
    found = []
    for pat in ELIGIBILITY_PATTERNS:
        m = re.search(pat, text, flags=re.I)
        if m:
            found.append(m.group(0).strip())
    if not found:
        return "See the bidding document; World Bank Procurement Regulations apply."
    return " ".join(found)[:900]


def to_row(n):
    text = clean_text(n.get("notice_text"))
    title = (n.get("bid_description") or "").strip() or n.get("project_name", "")
    country = n.get("project_ctry_name", "")
    buyer = n.get("contact_organization") or n.get("project_name", "")
    summary = (
        f"{n.get('procurement_method_name', 'Open tender')} under the World Bank-financed "
        f"project '{n.get('project_name', '')}' in {country}. "
        f"Reference {n.get('bid_reference_no', '')}. "
    ) + text[:500]
    return {
        "quality_score": score(n),
        "notice_id": n.get("id", ""),
        "original_title": f"{country} – {title}" if country else title,
        "buyer_name": buyer,
        "country": country,
        "deadline": deadline_of(n),
        "estimated_value_eur": "",
        "tender_url": f"https://projects.worldbank.org/en/projects-operations/procurement-detail/{n.get('id', '')}",
        "english_summary": summary.strip(),
        "what_they_want": title,
        "eligibility_requirements": eligibility(text),
        "evaluation_criteria": "Lowest evaluated substantially responsive bid (World Bank standard), unless the bidding document says otherwise.",
        "language_detected": n.get("notice_lang_name", "English"),
    }


def main():
    today = date.today()
    seen, kept = set(), []
    stats = {"fetched": 0, "not_open": 0, "out_of_scope": 0, "excluded": 0}

    for q in QUERIES:
        for page in range(PAGES_PER_QUERY):
            batch = fetch(q, page * ROWS)
            if not batch:
                break
            for n in batch:
                nid = n.get("id")
                if not nid or nid in seen:
                    continue
                seen.add(nid)
                stats["fetched"] += 1
                if not is_open(n, today):
                    stats["not_open"] += 1
                    continue
                if not in_scope(n):
                    stats["out_of_scope"] += 1
                    continue
                if is_excluded(title=n.get("bid_description", "")):
                    stats["excluded"] += 1
                    continue
                kept.append(to_row(n))
            # Results are sorted newest first: stop paging once a page is all closed.
            if all(deadline_of(n) and deadline_of(n) < today.isoformat() for n in batch):
                break
            time.sleep(1)

    kept.sort(key=lambda r: (-int(r["quality_score"]), r["deadline"] or "9999"))
    os.makedirs("results", exist_ok=True)
    with open(OUT, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(kept)

    print(f"World Bank: {stats['fetched']} unique notices checked; "
          f"{stats['not_open']} closed or not a bid call; "
          f"{stats['out_of_scope']} out of scope; {stats['excluded']} excluded by scope rules.")
    print(f"Done — {len(kept)} open tenders written to {OUT}")


if __name__ == "__main__":
    main()
