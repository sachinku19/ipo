from __future__ import annotations
from typing import Optional
from pydantic import BaseModel


class FinancialPeriodOutput(BaseModel):
    financial_year: str
    revenue_growth_pct: Optional[float]
    profit_growth_pct: Optional[float]
    ebitda_margin_pct: Optional[float]
    pat_margin_pct: Optional[float]
    debt_to_equity: Optional[float]
    net_cash_change: Optional[float]
    ocf_to_ebitda_pct: Optional[float]
    warnings: list[str]


class FullFinancialAnalysisOutput(BaseModel):
    company_id: str
    fresh_issue_pct: Optional[float]
    ofs_pct: Optional[float]
    periods: list[FinancialPeriodOutput]
