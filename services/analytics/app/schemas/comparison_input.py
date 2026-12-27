from __future__ import annotations
from typing import Optional
from pydantic import BaseModel, Field


class PeerItemInput(BaseModel):
    company_name: str
    reporting_period: Optional[str] = None
    pe_ratio: Optional[float] = None


class ComparisonInput(BaseModel):
    issuer_period: Optional[str] = None
    peers: list[PeerItemInput] = Field(default_factory=list)
