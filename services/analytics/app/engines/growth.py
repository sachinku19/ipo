from __future__ import annotations
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional


def _to_dec(value: Optional[float | int | str | Decimal]) -> Optional[Decimal]:
    if value is None:
        return None
    return Decimal(str(value))


def _round2(value: Decimal) -> float:
    return float(value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def revenue_growth_pct(current: Optional[float], previous: Optional[float]) -> Optional[float]:
    """((Current Revenue - Previous Revenue) / Previous Revenue) * 100. Requires positive prior revenue."""
    cur, prev = _to_dec(current), _to_dec(previous)
    if cur is None or prev is None or prev <= 0:
        return None
    return _round2(((cur - prev) / prev) * Decimal("100"))


def profit_growth_pct(current: Optional[float], previous: Optional[float]) -> Optional[float]:
    """((Current PAT - Previous PAT) / abs(Previous PAT)) * 100. Requires non-zero prior PAT."""
    cur, prev = _to_dec(current), _to_dec(previous)
    if cur is None or prev is None or prev == 0:
        return None
    return _round2(((cur - prev) / abs(prev)) * Decimal("100"))
