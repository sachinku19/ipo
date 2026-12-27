from __future__ import annotations
from typing import Literal, Optional
from pydantic import BaseModel, Field


class FinancialPeriodInput(BaseModel):
    financial_year: str
    unit: Literal["INR_CRORE", "INR_LAKH", "INR"] = "INR_CRORE"
    revenue: Optional[float] = None
    previous_revenue: Optional[float] = None
    ebitda: Optional[float] = None
    pat: Optional[float] = None
    previous_pat: Optional[float] = None
    borrowings: Optional[float] = None
    net_worth: Optional[float] = None
    operating_cash_flow: Optional[float] = None
    investing_cash_flow: Optional[float] = None
    financing_cash_flow: Optional[float] = None
    eps: Optional[float] = None


class FullFinancialAnalysisRequest(BaseModel):
    company_id: str = Field(..., min_length=1)
    periods: list[FinancialPeriodInput] = Field(default_factory=list)
    fresh_issue: Optional[float] = None
    offer_for_sale: Optional[float] = None
    total_issue_size: Optional[float] = None
