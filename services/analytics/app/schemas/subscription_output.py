from __future__ import annotations
from typing import Optional
from pydantic import BaseModel


class MomentumOutput(BaseModel):
    absolute_change: Optional[float]
    relative_change_pct: Optional[float]
    direction: str
