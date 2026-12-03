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
