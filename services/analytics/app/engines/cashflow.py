from __future__ import annotations
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional


def cashflow_summary(
    operating: Optional[float],
    investing: Optional[float],
    financing: Optional[float],
    ebitda: Optional[float] = None,
) -> dict[str, Optional[float]]:
    net_cash_change: Optional[float] = None
    if operating is not None and investing is not None and financing is not None:
        total = Decimal(str(operating)) + Decimal(str(investing)) + Decimal(str(financing))
        net_cash_change = float(total.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))

    ocf_to_ebitda_pct: Optional[float] = None
    if operating is not None and ebitda is not None and Decimal(str(ebitda)) > 0:
        ratio = (Decimal(str(operating)) / Decimal(str(ebitda))) * Decimal("100")
        ocf_to_ebitda_pct = float(ratio.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))

    return {
        "net_cash_change": net_cash_change,
        "ocf_to_ebitda_pct": ocf_to_ebitda_pct,
    }
