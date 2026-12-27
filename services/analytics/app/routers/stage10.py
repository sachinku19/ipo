"""FastAPI router for Stage 10 Advanced Intelligence endpoints."""
from __future__ import annotations

from typing import Any, Dict, List
from fastapi import APIRouter
from app.anomaly_detection.detector import detect_anomalies
from app.backtesting.evaluator import run_chronological_backtest
from app.scoring.explainable import compute_explainable_scores
from app.sector_analysis.aggregator import aggregate_sectors

router = APIRouter(prefix="/analytics", tags=["stage10-intelligence"])


@router.post("/anomalies/detect")
def api_detect_anomalies(payload: Dict[str, Any]):
    return {"success": True, "data": detect_anomalies(payload)}


@router.post("/scoring/explain")
def api_scoring_explain(payload: Dict[str, Any]):
    return {"success": True, "data": compute_explainable_scores(payload)}


@router.post("/backtesting/run")
def api_backtesting_run(payload: Dict[str, Any]):
    observations: List[Dict[str, Any]] = payload.get("observations") or []
    return {"success": True, "data": run_chronological_backtest(observations)}


@router.post("/sectors/analyze")
def api_sectors_analyze(payload: Dict[str, Any]):
    records: List[Dict[str, Any]] = payload.get("records") or []
    include_fixtures = bool(payload.get("includeFixtures", False))
    return {"success": True, "data": aggregate_sectors(records, include_fixtures=include_fixtures)}


@router.post("/intelligence/generate")
def api_intelligence_generate(payload: Dict[str, Any]):
    anomalies = detect_anomalies(payload)
    scores = compute_explainable_scores(payload)
    return {"success": True, "data": {"anomalies": anomalies, "scores": scores}}


@router.post("/reports/prepare")
def api_reports_prepare(payload: Dict[str, Any]):
    scores = compute_explainable_scores(payload)
    anomalies = detect_anomalies(payload)
    return {
        "success": True,
        "data": {
            "scores": scores,
            "anomalies": anomalies,
            "missingDataWarnings": [
                d["label"] for d in scores["dimensions"] if d["status"] == "INSUFFICIENT_DATA"
            ],
        },
    }
