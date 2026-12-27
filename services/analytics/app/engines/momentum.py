from __future__ import annotations
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional


def calculate_momentum(
    latest_subscription: Optional[float],
    previous_subscription: Optional[float],
) -> dict[str, Optional[float] | str]:
    """
    Absolute change = Latest - Previous
    Relative change = ((Latest - Previous) / Previous) * 100
    Safely returns None when previous is missing or <= 0.
    """
    if latest_subscription is None or previous_subscription is None:
        return {
            "absolute_change": None,
            "relative_change_pct": None,
            "direction": "UNAVAILABLE",
        }

    lat = Decimal(str(latest_subscription))
    prev = Decimal(str(previous_subscription))
    if lat < 0 or prev < 0:
        return {
            "absolute_change": None,
            "relative_change_pct": None,
            "direction": "INVALID",
        }

    diff = lat - prev
    abs_change = float(diff.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
    rel_change: Optional[float] = None
    if prev > 0:
        rel_change = float(((diff / prev) * Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))

    direction = "UP" if diff > 0 else "DOWN" if diff < 0 else "FLAT"
    return {
        "absolute_change": abs_change,
        "relative_change_pct": rel_change,
        "direction": direction,
    }
