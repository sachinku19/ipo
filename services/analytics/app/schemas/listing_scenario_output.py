from __future__ import annotations
from pydantic import BaseModel


class ScenarioOutcomeOutput(BaseModel):
    name: str
    assumed_return_pct: float
    assumed_listing_price: float
    investment_amount: float
    listing_value: float
    profit_or_loss: float
    return_pct: float


class ListingScenarioOutput(BaseModel):
    issue_price: float
    lot_size: int
    lots: int
    total_shares: int
    investment_amount: float
    scenarios: list[ScenarioOutcomeOutput]
    disclaimer: str
