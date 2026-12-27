from __future__ import annotations
from typing import Optional
from pydantic import BaseModel, Field


class GmpObservationPoint(BaseModel):
    value: Optional[float] = None
    observed_at: str
    source_name: Optional[str] = None


class GmpAnalyticsRequest(BaseModel):
    upper_price_band: Optional[float] = None
    issue_price: Optional[float] = None
    lot_size: Optional[int] = None
    latest_gmp: Optional[float] = None
    observations: list[GmpObservationPoint] = Field(default_factory=list)
