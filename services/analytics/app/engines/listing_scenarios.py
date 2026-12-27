from __future__ import annotations
from decimal import Decimal, ROUND_HALF_UP


def _round2(val: Decimal) -> float:
    return float(val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def calculate_listing_scenarios(
    issue_price: float,
    lot_size: int,
    lots: int,
    scenarios: list[dict],
) -> dict:
    if issue_price <= 0 or lot_size <= 0 or lots <= 0:
        raise ValueError("issue_price, lot_size, and lots must all be strictly positive.")

    price = Decimal(str(issue_price))
    qty = Decimal(str(lot_size * lots))
    investment = price * qty

    results: list[dict] = []
    for item in scenarios:
        ret_pct = Decimal(str(item["assumed_return_pct"]))
        assumed_listing = price * (Decimal("1") + ret_pct / Decimal("100"))
        listing_value = assumed_listing * qty
        pnl = listing_value - investment
        actual_ret_pct = (pnl / investment) * Decimal("100")

        results.append({
            "name": str(item["name"]),
            "assumed_return_pct": _round2(ret_pct),
            "assumed_listing_price": _round2(assumed_listing),
            "investment_amount": _round2(investment),
            "listing_value": _round2(listing_value),
            "profit_or_loss": _round2(pnl),
            "return_pct": _round2(actual_ret_pct),
        })

    return {
        "issue_price": _round2(price),
        "lot_size": lot_size,
        "lots": lots,
        "total_shares": lot_size * lots,
        "investment_amount": _round2(investment),
        "scenarios": results,
        "disclaimer": "Hypothetical mathematical calculations based on user-selected assumptions — NOT forecasts or listing-price predictions.",
    }
