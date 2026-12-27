from __future__ import annotations
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional


def _round2(value: Decimal) -> float:
    return float(value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def ebitda_margin_pct(ebitda: Optional[float], revenue: Optional[float]) -> Optional[float]:
    """(EBITDA / Revenue) * 100. Returns None when revenue <= 0 or missing."""
    if ebitda is None or revenue is None:
        return None
    rev = Decimal(str(revenue))
    if rev <= 0:
        return None
    return _round2((Decimal(str(ebitda)) / rev) * Decimal("100"))


def pat_margin_pct(pat: Optional[float], revenue: Optional[float]) -> Optional[float]:
    """(PAT / Revenue) * 100. Returns None when revenue <= 0 or missing."""
    if pat is None or revenue is None:
        return None
    rev = Decimal(str(revenue))
    if rev <= 0:
        return None
    return _round2((Decimal(str(pat)) / rev) * Decimal("100"))
