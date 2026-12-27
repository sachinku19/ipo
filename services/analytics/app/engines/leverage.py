from __future__ import annotations
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional


def debt_to_equity(borrowings: Optional[float], net_worth: Optional[float]) -> Optional[float]:
    """Total Borrowings / Shareholders' Equity. Returns None for missing, zero, or negative equity."""
    if borrowings is None or net_worth is None:
        return None
    debt, eq = Decimal(str(borrowings)), Decimal(str(net_worth))
    if eq <= 0 or debt < 0:
        return None
    return float((debt / eq).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
