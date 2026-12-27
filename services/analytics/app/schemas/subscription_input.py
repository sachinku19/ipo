from __future__ import annotations
from typing import Optional
from pydantic import BaseModel


class SubscriptionAnalyticsRequest(BaseModel):
    qib: Optional[float] = None
    nii: Optional[float] = None
    retail: Optional[float] = None
    employee: Optional[float] = None
    shareholder: Optional[float] = None
    total: Optional[float] = None
    shares_bid: Optional[int] = None
    shares_offered: Optional[int] = None


class MomentumRequest(BaseModel):
    latest_subscription: Optional[float] = None
    previous_subscription: Optional[float] = None


class SentimentRequest(BaseModel):
    gmp_pct: Optional[float] = None
    total_subscription: Optional[float] = None
