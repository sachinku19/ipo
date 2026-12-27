from __future__ import annotations
from typing import Optional
from pydantic import BaseModel


class ValuationInput(BaseModel):
    company_id: str
    issue_price: Optional[float] = None
    eps: Optional[float] = None
    revenue_per_share: Optional[float] = None
    book_value_per_share: Optional[float] = None
    post_issue_shares_cr: Optional[float] = None
    borrowings_cr: Optional[float] = None
    cash_cr: Optional[float] = None
    ebitda_cr: Optional[float] = None
