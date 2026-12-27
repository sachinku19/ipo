from __future__ import annotations
from app.engines.financial_metrics import safe_growth_pct, safe_margin_pct, safe_pe_ratio
from app.schemas.metrics import CalculatedMetricsOutput, FinancialMetricsInput


def compute_financial_metrics(payload: FinancialMetricsInput) -> CalculatedMetricsOutput:
    notes: list[str] = []

    revenue_growth = safe_growth_pct(payload.revenue, payload.previous_revenue)
    if revenue_growth is None and (payload.revenue is not None or payload.previous_revenue is not None):
        notes.append("Revenue growth unavailable: requires positive prior-period revenue.")

    profit_growth = safe_growth_pct(payload.profit_after_tax, payload.previous_profit_after_tax)
    if profit_growth is None and (
        payload.profit_after_tax is not None or payload.previous_profit_after_tax is not None
    ):
        notes.append("Profit growth unavailable: requires positive prior-period PAT.")

    ebitda_margin = safe_margin_pct(payload.ebitda, payload.revenue)
    if ebitda_margin is None and payload.ebitda is not None:
        notes.append("EBITDA margin unavailable: requires positive revenue.")

    net_margin = safe_margin_pct(payload.profit_after_tax, payload.revenue)
    if net_margin is None and payload.profit_after_tax is not None:
        notes.append("Net profit margin unavailable: requires positive revenue.")

    pe_ratio = safe_pe_ratio(payload.share_price, payload.eps)
    if pe_ratio is None and (payload.share_price is not None or payload.eps is not None):
        notes.append("P/E ratio unavailable: requires positive share price and positive EPS.")

    return CalculatedMetricsOutput(
        ipo_id=payload.ipo_id,
        financial_year=payload.financial_year,
        currency=payload.currency,
        unit=payload.unit,
        revenue_growth_pct=revenue_growth,
        profit_growth_pct=profit_growth,
        ebitda_margin_pct=ebitda_margin,
        net_profit_margin_pct=net_margin,
        pe_ratio=pe_ratio,
        notes=notes,
    )
