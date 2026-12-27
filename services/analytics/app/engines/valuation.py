from __future__ import annotations
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional


def _round2(value: Decimal) -> float:
    return float(value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def price_to_earnings(issue_price: Optional[float], eps: Optional[float]) -> Optional[float]:
    """Issue Price / EPS. Undefined for missing, zero, or negative price/EPS."""
    if issue_price is None or eps is None:
        return None
    p, e = Decimal(str(issue_price)), Decimal(str(eps))
    if p <= 0 or e <= 0:
        return None
    return _round2(p / e)


def price_to_sales(issue_price: Optional[float], revenue_per_share: Optional[float]) -> Optional[float]:
    """Issue Price / Revenue per Share. Undefined for missing, zero, or negative inputs."""
    if issue_price is None or revenue_per_share is None:
        return None
    p, rps = Decimal(str(issue_price)), Decimal(str(revenue_per_share))
    if p <= 0 or rps <= 0:
        return None
    return _round2(p / rps)


def price_to_book(issue_price: Optional[float], book_value_per_share: Optional[float]) -> Optional[float]:
    """Issue Price / Book Value per Share."""
    if issue_price is None or book_value_per_share is None:
        return None
    p, bv = Decimal(str(issue_price)), Decimal(str(book_value_per_share))
    if p <= 0 or bv <= 0:
        return None
    return _round2(p / bv)


def issue_split_pct(fresh_issue: Optional[float], ofs: Optional[float], total_issue: Optional[float]) -> dict[str, Optional[float]]:
    """Fresh Issue % and OFS % of total issue size."""
    if total_issue is None or Decimal(str(total_issue)) <= 0:
        return {"fresh_issue_pct": None, "ofs_pct": None}
    total = Decimal(str(total_issue))
    fresh_pct = _round2((Decimal(str(fresh_issue)) / total) * Decimal("100")) if fresh_issue is not None and fresh_issue >= 0 else None
    ofs_pct = _round2((Decimal(str(ofs)) / total) * Decimal("100")) if ofs is not None and ofs >= 0 else None
    return {"fresh_issue_pct": fresh_pct, "ofs_pct": ofs_pct}


def market_cap_cr(issue_price: Optional[float], post_issue_shares_cr: Optional[float]) -> Optional[float]:
    if issue_price is None or post_issue_shares_cr is None:
        return None
    p, shares = Decimal(str(issue_price)), Decimal(str(post_issue_shares_cr))
    if p <= 0 or shares <= 0:
        return None
    return _round2(p * shares)
