from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from fastapi import APIRouter
from app.engines.cashflow import cashflow_summary
from app.engines.comparison import compare_peers
from app.engines.growth import profit_growth_pct, revenue_growth_pct
from app.engines.leverage import debt_to_equity
from app.engines.profitability import ebitda_margin_pct, pat_margin_pct
from app.engines.valuation import (
    issue_split_pct,
    market_cap_cr,
    price_to_book,
    price_to_earnings,
    price_to_sales,
)
from app.schemas.comparison_input import ComparisonInput
from app.schemas.financial_input import FullFinancialAnalysisRequest
from app.schemas.financial_output import FinancialPeriodOutput, FullFinancialAnalysisOutput
from app.schemas.valuation_input import ValuationInput

router = APIRouter(prefix="/api/v1/analysis", tags=["analysis"])


@router.post("/financials")
def analyze_financials(payload: FullFinancialAnalysisRequest):
    split = issue_split_pct(payload.fresh_issue, payload.offer_for_sale, payload.total_issue_size)
    outputs: list[FinancialPeriodOutput] = []

    units_seen = {p.unit for p in payload.periods}
    if len(units_seen) > 1:
        unit_warning = "Inconsistent monetary units detected across reporting periods."
    else:
        unit_warning = None

    for p in payload.periods:
        warnings: list[str] = []
        if unit_warning:
            warnings.append(unit_warning)

        rev_g = revenue_growth_pct(p.revenue, p.previous_revenue)
        pat_g = profit_growth_pct(p.pat, p.previous_pat)
        eb_m = ebitda_margin_pct(p.ebitda, p.revenue)
        pat_m = pat_margin_pct(p.pat, p.revenue)
        dte = debt_to_equity(p.borrowings, p.net_worth)
        cf = cashflow_summary(p.operating_cash_flow, p.investing_cash_flow, p.financing_cash_flow, p.ebitda)

        if p.net_worth is not None and p.net_worth <= 0:
            warnings.append("Debt-to-equity omitted: non-positive shareholders' equity.")
        if p.previous_pat is not None and p.previous_pat < 0:
            warnings.append("Profit growth calculated against negative prior PAT using abs(previous).")

        outputs.append(
            FinancialPeriodOutput(
                financial_year=p.financial_year,
                revenue_growth_pct=rev_g,
                profit_growth_pct=pat_g,
                ebitda_margin_pct=eb_m,
                pat_margin_pct=pat_m,
                debt_to_equity=dte,
                net_cash_change=cf["net_cash_change"],
                ocf_to_ebitda_pct=cf["ocf_to_ebitda_pct"],
                warnings=warnings,
            )
        )

    result = FullFinancialAnalysisOutput(
        company_id=payload.company_id,
        fresh_issue_pct=split["fresh_issue_pct"],
        ofs_pct=split["ofs_pct"],
        periods=outputs,
    )
    return {
        "success": True,
        "data": result.model_dump(),
        "meta": {"timestamp": datetime.now(timezone.utc).isoformat()},
    }


@router.post("/valuation")
def analyze_valuation(payload: ValuationInput):
    mcap = market_cap_cr(payload.issue_price, payload.post_issue_shares_cr)
    ev: float | None = None
    ev_ebitda: float | None = None
    if mcap is not None and payload.borrowings_cr is not None and payload.cash_cr is not None:
        ev_dec = Decimal(str(mcap)) + Decimal(str(payload.borrowings_cr)) - Decimal(str(payload.cash_cr))
        ev = float(ev_dec.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
        if payload.ebitda_cr is not None and payload.ebitda_cr > 0:
            ev_ebitda = float((ev_dec / Decimal(str(payload.ebitda_cr))).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))

    return {
        "success": True,
        "data": {
            "company_id": payload.company_id,
            "issue_price": payload.issue_price,
            "pe_ratio": price_to_earnings(payload.issue_price, payload.eps),
            "price_to_sales": price_to_sales(payload.issue_price, payload.revenue_per_share),
            "pb_ratio": price_to_book(payload.issue_price, payload.book_value_per_share),
            "market_cap_cr": mcap,
            "enterprise_value_cr": ev,
            "ev_to_ebitda": ev_ebitda,
        },
        "meta": {"timestamp": datetime.now(timezone.utc).isoformat()},
    }


@router.post("/compare")
def analyze_comparison(payload: ComparisonInput):
    result = compare_peers(payload.issuer_period, [p.model_dump() for p in payload.peers])
    return {
        "success": True,
        "data": result,
        "meta": {"timestamp": datetime.now(timezone.utc).isoformat()},
    }
