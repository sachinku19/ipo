from datetime import datetime, timezone
from fastapi import APIRouter
from app.schemas.metrics import FinancialMetricsInput
from app.services.calculation_service import compute_financial_metrics

router = APIRouter(prefix="/api/v1/metrics", tags=["metrics"])


@router.post("/calculate")
def calculate_metrics(payload: FinancialMetricsInput):
    result = compute_financial_metrics(payload)
    return {
        "success": True,
        "data": result.model_dump(),
        "meta": {"timestamp": datetime.now(timezone.utc).isoformat()},
    }
