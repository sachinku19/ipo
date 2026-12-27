from fastapi.testclient import TestClient
from app.main import app
from app.engines.gmp_calculator import calculate_gmp_metrics
from app.engines.gmp_trends import analyze_gmp_trends
from app.engines.momentum import calculate_momentum
from app.engines.listing_scenarios import calculate_listing_scenarios
from app.engines.sentiment_matrix import evaluate_sentiment_matrix

client = TestClient(app)


def test_example_a_gmp_calculation():
    # Prompt Example A: Upper band 539, GMP 120, lot 27 -> 659 listing, 3240 gain
    res = calculate_gmp_metrics(upper_price_band=539, gmp_value=120, lot_size=27)
    assert res["hypothetical_listing_price"] == 659.0
    assert res["hypothetical_gain_per_share"] == 120.0
    assert res["hypothetical_lot_gain"] == 3240.0
    assert res["gmp_pct"] == 22.26


def test_gmp_negative_missing_and_zero_band():
    neg = calculate_gmp_metrics(500, -40, 30)
    assert neg["hypothetical_listing_price"] == 460.0
    assert neg["hypothetical_lot_gain"] == -1200.0
    assert neg["gmp_pct"] == -8.0

    missing = calculate_gmp_metrics(500, None, 30)
    assert missing["gmp_pct"] is None

    zero_band = calculate_gmp_metrics(0, 50, 30)
    assert zero_band["gmp_pct"] is None


def test_gmp_trends_and_conflict_detection():
    trend = analyze_gmp_trends([
        {"value": 80, "observed_at": "2026-12-20T10:00:00Z", "source_name": "Source A"},
        {"value": 100, "observed_at": "2026-12-21T10:00:00Z", "source_name": "Source A"},
        {"value": 115, "observed_at": "2026-12-21T10:00:00Z", "source_name": "Source B"},
    ])
    assert trend["count"] == 3
    assert trend["has_source_conflict"] is True
    assert trend["absolute_change"] == 15.0


def test_example_b_subscription_momentum():
    # Prompt Example B: Previous 12.5x, latest 18.75x -> +50%
    res = calculate_momentum(latest_subscription=18.75, previous_subscription=12.5)
    assert res["absolute_change"] == 6.25
    assert res["relative_change_pct"] == 50.0
    assert res["direction"] == "UP"

    zero_prev = calculate_momentum(10.0, 0.0)
    assert zero_prev["absolute_change"] == 10.0
    assert zero_prev["relative_change_pct"] is None

    missing = calculate_momentum(10.0, None)
    assert missing["direction"] == "UNAVAILABLE"


def test_listing_scenarios_and_sentiment_matrix():
    out = calculate_listing_scenarios(
        issue_price=539,
        lot_size=27,
        lots=2,
        scenarios=[
            {"name": "Bearish", "assumed_return_pct": -10},
            {"name": "Neutral", "assumed_return_pct": 0},
            {"name": "Bullish", "assumed_return_pct": 25},
        ],
    )
    assert out["total_shares"] == 54
    assert out["investment_amount"] == 29106.0
    assert out["scenarios"][0]["profit_or_loss"] == -2910.6
    assert out["scenarios"][1]["profit_or_loss"] == 0.0
    assert out["scenarios"][2]["return_pct"] == 25.0

    assert evaluate_sentiment_matrix(20.0, 30.0)["quadrant"] == "HIGH_GMP_HIGH_SUB"
    assert evaluate_sentiment_matrix(20.0, 2.0)["quadrant"] == "HIGH_GMP_LOW_SUB"
    assert evaluate_sentiment_matrix(2.0, 25.0)["quadrant"] == "LOW_GMP_HIGH_SUB"
    assert evaluate_sentiment_matrix(2.0, 1.5)["quadrant"] == "LOW_GMP_LOW_SUB"
    assert evaluate_sentiment_matrix(None, 25.0)["quadrant"] == "INSUFFICIENT_DATA"


def test_stage4_fastapi_endpoints():
    r_gmp = client.post("/api/v1/analytics/gmp", json={"upper_price_band": 539, "latest_gmp": 120, "lot_size": 27})
    assert r_gmp.status_code == 200
    assert r_gmp.json()["data"]["hypothetical_lot_gain"] == 3240.0

    r_mom = client.post("/api/v1/analytics/momentum", json={"latest_subscription": 18.75, "previous_subscription": 12.5})
    assert r_mom.status_code == 200
    assert r_mom.json()["data"]["relative_change_pct"] == 50.0

    r_bad = client.post("/api/v1/analytics/listing-scenarios", json={"issue_price": 0, "lot_size": 27, "lots": 1})
    assert r_bad.status_code == 422
