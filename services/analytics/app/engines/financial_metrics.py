from __future__ import annotations
from typing import Optional


def safe_growth_pct(current: Optional[float], previous: Optional[float]) -> Optional[float]:
    """Return period-over-period growth %, or None if base is missing or <= 0."""
    if current is None or previous is None or previous <= 0:
        return None
    return round(((current - previous) / previous) * 100.0, 2)


def safe_margin_pct(numerator: Optional[float], revenue: Optional[float]) -> Optional[float]:
    """Return margin % relative to revenue, or None if inputs missing or revenue <= 0."""
    if numerator is None or revenue is None or revenue <= 0:
        return None
    return round((numerator / revenue) * 100.0, 2)


def safe_pe_ratio(share_price: Optional[float], eps: Optional[float]) -> Optional[float]:
    """Return P/E multiple when both share price and EPS are strictly positive."""
    if share_price is None or eps is None or share_price <= 0 or eps <= 0:
        return None
    return round(share_price / eps, 2)
