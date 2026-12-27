from __future__ import annotations
from typing import Optional
from pydantic import BaseModel


class GmpAnalyticsOutput(BaseModel):
    gmp_pct: Optional[float]
    hypothetical_listing_price: Optional[float]
    hypothetical_gain_per_share: Optional[float]
    hypothetical_lot_gain: Optional[float]
    trend: dict
    disclaimer: str
