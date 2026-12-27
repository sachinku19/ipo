from datetime import datetime, timezone
from fastapi import APIRouter
from app.engines.gmp_calculator import calculate_gmp_metrics
from app.engines.gmp_trends import analyze_gmp_trends
from app.engines.listing_scenarios import calculate_listing_scenarios
from app.engines.momentum import calculate_momentum
from app.engines.sentiment_matrix import evaluate_sentiment_matrix
from app.engines.subscription_analysis import analyze_subscription_categories
from app.schemas.gmp_input import GmpAnalyticsRequest
from app.schemas.listing_scenario_input import ListingScenarioRequest
from app.schemas.subscription_input import MomentumRequest, SentimentRequest, SubscriptionAnalyticsRequest

router = APIRouter(prefix="/api/v1/analytics", tags=["intelligence"])


@router.post("/gmp")
def analytics_gmp(payload: GmpAnalyticsRequest):
    calc = calculate_gmp_metrics(
        payload.upper_price_band,
        payload.latest_gmp,
        payload.lot_size,
        payload.issue_price,
    )
    trend = analyze_gmp_trends([o.model_dump() for o in payload.observations])
    return {
        "success": True,
        "data": {
            **calc,
            "trend": trend,
            "disclaimer": "Unofficial grey market arithmetic scenarios only — not guaranteed or predicted listing outcomes.",
        },
        "meta": {"timestamp": datetime.now(timezone.utc).isoformat()},
    }


@router.post("/subscription")
def analytics_subscription(payload: SubscriptionAnalyticsRequest):
    result = analyze_subscription_categories(**payload.model_dump())
    return {
        "success": True,
        "data": result,
        "meta": {"timestamp": datetime.now(timezone.utc).isoformat()},
    }


@router.post("/momentum")
def analytics_momentum(payload: MomentumRequest):
    result = calculate_momentum(payload.latest_subscription, payload.previous_subscription)
    return {
        "success": True,
        "data": result,
        "meta": {"timestamp": datetime.now(timezone.utc).isoformat()},
    }


@router.post("/listing-scenarios")
def analytics_listing_scenarios(payload: ListingScenarioRequest):
    result = calculate_listing_scenarios(
        payload.issue_price,
        payload.lot_size,
        payload.lots,
        [s.model_dump() for s in payload.scenarios],
    )
    return {
        "success": True,
        "data": result,
        "meta": {"timestamp": datetime.now(timezone.utc).isoformat()},
    }


@router.post("/sentiment")
def analytics_sentiment(payload: SentimentRequest):
    result = evaluate_sentiment_matrix(payload.gmp_pct, payload.total_subscription)
    return {
        "success": True,
        "data": result,
        "meta": {"timestamp": datetime.now(timezone.utc).isoformat()},
    }
