from __future__ import annotations
from pydantic import BaseModel, Field


class ScenarioAssumptionInput(BaseModel):
    name: str = Field(..., min_length=1, max_length=40)
    assumed_return_pct: float = Field(..., ge=-95, le=500)


class ListingScenarioRequest(BaseModel):
    issue_price: float = Field(..., gt=0)
    lot_size: int = Field(..., gt=0)
    lots: int = Field(default=1, ge=1, le=1000)
    scenarios: list[ScenarioAssumptionInput] = Field(
        default_factory=lambda: [
            ScenarioAssumptionInput(name="Bearish", assumed_return_pct=-10),
            ScenarioAssumptionInput(name="Neutral", assumed_return_pct=0),
            ScenarioAssumptionInput(name="Bullish", assumed_return_pct=25),
        ]
    )
