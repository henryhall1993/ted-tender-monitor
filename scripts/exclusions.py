"""Shared scope rules for all fetchers.

MedTender Watch focuses on laboratory, analytical and selected medical
equipment. Medical gas, oxygen, suction/vacuum, anaesthesia and respiratory
products are deliberately out of scope, so tenders in those categories are
dropped before they reach the parser or the website.
"""
import re

# CPV code prefixes that are out of scope:
#   24111500  medical gases
#   33157     gas-therapy and respiratory devices (oxygen, ventilators)
#   33171     instruments for anaesthesia and resuscitation
#   33172     anaesthesia and resuscitation devices
EXCLUDED_CPV_PREFIXES = ("24111500", "33157", "33171", "33172")

EXCLUDED_TERMS = [
    "medical gas", "oxygen", "suction", "aspirator", "medical vacuum", "vacuum pipeline",
    "vacuum system", "anaesthe", "anesthe", "ventilator", "ventilation equipment",
    "respiratory", "cpap", "bipap", "nebuli", "flowmeter", "flow meter",
    "gas pipeline", "gas outlet", "gas terminal", "terminal unit", "bed head",
    "ceiling supply", "pendant system", "gas manifold", "zone valve",
    "medical air", "compressed air", "gas delivery", "gas therapy", "gas-therapy",
    "nitric oxide", "nitrous oxide", "entonox", "heliox",
]
_EXCLUDED_RE = re.compile("|".join(re.escape(t) for t in EXCLUDED_TERMS))


def _codes(cpv_codes):
    return [c.strip() for c in re.split(r"[|,\s]+", cpv_codes or "") if c.strip()]


def is_excluded(title="", cpv_codes="", description=""):
    """True if a tender belongs to an out-of-scope category.

    Dropped when the title names an excluded product, or when every CPV code on
    the notice is an excluded code (so a mixed lot that is mainly lab or
    imaging equipment is kept).
    """
    if _EXCLUDED_RE.search((title or "").lower()):
        return True
    codes = _codes(cpv_codes)
    if codes and all(c.startswith(EXCLUDED_CPV_PREFIXES) for c in codes):
        return True
    return False


# ── Off-scope noise (not equipment) ──────────────────────────────────────────
# Tenders whose title names one of these and no equipment word are dropped.
# Equipment words keep mixed tenders, e.g. "analysers and reagents" or
# "laboratory equipment and consumables".
OFF_SCOPE_TERMS = [
    "consumable", "reagent", "medicine", "pharmaceut", "drug", "vaccin",
    "condom", "sanitiz", "sanitis", "disinfect", "glove", "syringe", "needle",
    "dressing", "bandage", "incontinence", "nutrition", "food", "meal",
    "catering", "cleaning", "laundry", "waste", "furniture", "vehicle",
    "rolling stock", "navigation", "software", "computer", "printer",
    "clothing", "uniform", "footwear", "textile", "fuel", "construction",
    "building", "exhibition", "stationery", "insurance", "security services",
    # health and care services rather than equipment purchases
    "service", "nursing", "mental health", "supported living", "assessor",
    "doctors", "care home", "domiciliary", "homecare", "home care",
    "counselling", "staffing", "recruitment", "agency staff", "personnel",
    "health checks", "disabilities", "facilities management",
    # other non-equipment purchases seen in the feeds
    "office supplies", "office and computing", "road marking", "surfacing",
    "drapes", "theatre packs", "coveralls", "cable", "simulator",
    "personal care products",
]
EQUIPMENT_TERMS = [
    "equipment", "apparatus", "instrument", "analy", "device",
    "microscop", "spectro", "chromatograph", "scanner", "ultrasound",
    "centrifug", "incubator", "freezer", "detector", "meter", "x-ray",
]


def is_off_scope(title=""):
    """True if the title is about consumables, medicines or other non-equipment."""
    t = (title or "").lower()
    if not any(term in t for term in OFF_SCOPE_TERMS):
        return False
    return not any(term in t for term in EQUIPMENT_TERMS)
