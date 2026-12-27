from __future__ import annotations
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional


def _round2(val: Decimal) -> float:
    return float(val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def analyze_gmp_trends(observations: list[dict]) -> dict:
    """
    Computes timestamped GMP changes WITHOUT interpolating missing observations.
    Detects conflicting source values at identical timestamps.
    """
    valid = [o for o in observations if o.get("value") is not None]
    if not valid:
        return {
            "count": 0,
            "latest_value": None,
            "previous_value": None,
            "absolute_change": None,
            "relative_change_pct": None,
            "min_value": None,
            "max_value": None,
            "has_source_conflict": False,
        }

    ordered = sorted(valid, key=lambda o: str(o.get("observed_at", "")))
    values = [Decimal(str(o["value"])) for o in ordered]
    latest = values[-1]
    previous = values[-2] if len(values) >= 2 else None

    abs_change = _round2(latest - previous) if previous is not None else None
    rel_change: Optional[float] = None
    if previous is not None and previous != 0:
        rel_change = _round2(((latest - previous) / abs(previous)) * Decimal("100"))

    # Detect conflicts: same observed_at timestamp with distinct numeric values across sources
    by_ts: dict[str, set[float]] = {}
    for o in ordered:
        ts = str(o.get("observed_at", ""))
        by_ts.setdefault(ts, set()).add(float(o["value"]))
    has_conflict = any(len(vals) > 1 for vals in by_ts.values())

    return {
        "count": len(ordered),
        "latest_value": _round2(latest),
        "previous_value": _round2(previous) if previous is not None else None,
        "absolute_change": abs_change,
        "relative_change_pct": rel_change,
        "min_value": _round2(min(values)),
        "max_value": _round2(max(values)),
        "has_source_conflict": has_conflict,
    }
