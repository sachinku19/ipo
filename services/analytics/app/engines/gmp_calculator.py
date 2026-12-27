from __future__ import annotations
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional


def _round2(val: Decimal) -> float:
    return float(val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def calculate_gmp_metrics(
    upper_price_band: Optional[float],
    gmp_value: Optional[float],
    lot_size: Optional[int] = None,
    issue_price: Optional[float] = None,
) -> dict[str, Optional[float]]:
    """
    Arithmetic GMP scenario calculations (NOT guaranteed or predicted listing outcomes):
    - GMP % = (GMP / Upper Price Band) * 100
    - Hypothetical Listing Price = Upper Price Band + GMP
    - Hypothetical Gain/Share = Hypothetical Listing Price - Issue Price (defaults to upper band)
    - Hypothetical Lot Gain = Hypothetical Gain/Share * Lot Size
    """
    if upper_price_band is None or gmp_value is None:
        return {
            "gmp_pct": None,
            "hypothetical_listing_price": None,
            "hypothetical_gain_per_share": None,
            "hypothetical_lot_gain": None,
        }

    band = Decimal(str(upper_price_band))
    gmp = Decimal(str(gmp_value))
    if band <= 0:
        return {
            "gmp_pct": None,
            "hypothetical_listing_price": None,
            "hypothetical_gain_per_share": None,
            "hypothetical_lot_gain": None,
        }

    base_issue = Decimal(str(issue_price)) if issue_price is not None and issue_price > 0 else band
    hyp_listing = band + gmp
    gain_per_share = hyp_listing - base_issue
    gmp_pct = (gmp / band) * Decimal("100")

    lot_gain: Optional[float] = None
    if lot_size is not None and lot_size > 0:
        lot_gain = _round2(gain_per_share * Decimal(str(lot_size)))

    return {
        "gmp_pct": _round2(gmp_pct),
        "hypothetical_listing_price": _round2(hyp_listing),
        "hypothetical_gain_per_share": _round2(gain_per_share),
        "hypothetical_lot_gain": lot_gain,
    }
