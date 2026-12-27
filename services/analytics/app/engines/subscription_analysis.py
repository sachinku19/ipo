from __future__ import annotations
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional


def _round2(val: Decimal) -> float:
    return float(val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def analyze_subscription_categories(
    qib: Optional[float] = None,
    nii: Optional[float] = None,
    retail: Optional[float] = None,
    employee: Optional[float] = None,
    shareholder: Optional[float] = None,
    total: Optional[float] = None,
    shares_bid: Optional[int] = None,
    shares_offered: Optional[int] = None,
) -> dict:
    available = {
        k: v
        for k, v in {
            "qib": qib,
            "nii": nii,
            "retail": retail,
            "employee": employee,
            "shareholder": shareholder,
        }.items()
        if v is not None and v >= 0
    }

    computed_multiple: Optional[float] = None
    if shares_bid is not None and shares_offered is not None and shares_offered > 0 and shares_bid >= 0:
        computed_multiple = _round2(Decimal(str(shares_bid)) / Decimal(str(shares_offered)))

    leading_category: Optional[str] = None
    if available:
        leading_category = max(available, key=lambda k: available[k])

    return {
        "total_reported": total,
        "computed_multiple_from_shares": computed_multiple,
        "available_categories": list(available.keys()),
        "leading_category": leading_category,
        "demand_note": (
            "Subscription multiples describe bid volume relative to shares offered and do not guarantee listing gains or allotment probability."
        ),
    }
