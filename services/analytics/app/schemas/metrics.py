from __future__ import annotations
from typing import Literal, Optional
from pydantic import BaseModel, Field


class FinancialMetricsInput(BaseModel):
    ipo_id: str = Field(..., min_length=1, description="Identifier of the IPO")
    financial_year: str = Field(..., min_length=3, max_length=12, description="e.g. FY2025")
    currency: Literal["INR"] = "INR"
    unit: Literal["INR_CRORE", "INR_LAKH", "INR"] = "INR_CRORE"
    revenue: Optional[float] = Field(default=None, description="Current period revenue")
    previous_revenue: Optional[float] = Field(default=None, description="Prior period revenue")
    ebitda: Optional[float] = Field(default=None, description="Operating profit before D&A")
    profit_after_tax: Optional[float] = Field(default=None, description="Net profit after tax")
    previous_profit_after_tax: Optional[float] = Field(default=None, description="Prior period PAT")
    share_price: Optional[float] = Field(default=None, description="Per-share price in INR")
    eps: Optional[float] = Field(default=None, description="Diluted EPS in INR")
    debt: Optional[float] = Field(default=None, description="Total borrowings")


class CalculatedMetricsOutput(BaseModel):
    ipo_id: str
    financial_year: str
    currency: Literal["INR"]
    unit: Literal["INR_CRORE", "INR_LAKH", "INR"]
    revenue_growth_pct: Optional[float]
    profit_growth_pct: Optional[float]
    ebitda_margin_pct: Optional[float]
    net_profit_margin_pct: Optional[float]
    pe_ratio: Optional[float]
    notes: list[str]
