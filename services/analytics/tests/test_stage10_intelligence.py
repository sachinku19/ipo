"""Stage 10 deterministic intelligence tests (isolated test fixtures only)."""
from fastapi.testclient import TestClient
from app.main import app
from app.anomaly_detection.detector import detect_anomalies, robust_z_score
from app.scoring.explainable import compute_explainable_scores
from app.backtesting.evaluator import run_chronological_backtest
from app.sector_analysis.aggregator import aggregate_sectors

client = TestClient(app)


def test_robust_z_score_and_anomaly_detection_reproducible():
    # Isolated synthetic test fixture
    z = robust_z_score(120.0, [20.0, 22.0, 24.0, 21.0, 23.0])
    assert z is not None and z > 5.0

    payload = {
        "slug": "test-fixture-ipo",
        "companyName": "Test Fixture Ltd",
        "isDevelopmentFixture": True,
        "gmpObservations": [
            {"value": 40, "sourceName": "SrcA"},
            {"value": 80, "sourceName": "SrcB"},
        ],
        "subscriptionTotals": [1.5, 9.0],
        "financials": [
            {"financialYear": "FY25", "revenueFromOperations": 100, "operatingCashFlow": 25, "ebitdaMarginPct": 18.0, "patMarginPct": 10.0},
            {"financialYear": "FY26", "revenueFromOperations": 140, "operatingCashFlow": 10, "ebitdaMarginPct": 11.0, "patMarginPct": 6.0},
        ],
        "issuerPe": 120.0,
        "peerPes": [20.0, 22.0, 24.0, 25.0],
        "freshIssuePct": 15.0,
        "dataAgeHours": 96.0,
    }
    first = detect_anomalies(payload)
    second = detect_anomalies(payload)
    assert [a["anomalyType"] for a in first["anomalies"]] == [a["anomalyType"] for a in second["anomalies"]]
    types = {a["anomalyType"] for a in first["anomalies"]}
    assert {
        "GMP_SUDDEN_MOVE",
        "GMP_SOURCE_CONFLICT",
        "SUBSCRIPTION_ACCELERATION",
        "REVENUE_CASHFLOW_DIVERGENCE",
        "MARGIN_SWING",
        "VALUATION_OUTLIER",
        "FRESH_OFS_CONCENTRATION",
        "DATA_STALENESS",
    }.issubset(types)


def test_explainable_scoring_marks_missing_as_insufficient_data():
    empty = compute_explainable_scores({"slug": "bare-ipo", "companyName": "Bare IPO"})
    by_dim = {d["dimension"]: d for d in empty["dimensions"]}
    assert by_dim["FINANCIAL_STRENGTH"]["status"] == "INSUFFICIENT_DATA"
    assert by_dim["FINANCIAL_STRENGTH"]["score"] is None
    assert by_dim["VALUATION_CONTEXT"]["status"] == "INSUFFICIENT_DATA"
    assert by_dim["DATA_RELIABILITY"]["status"] == "AVAILABLE"


def test_backtesting_chronological_and_anti_leakage():
    empty_res = run_chronological_backtest([])
    assert empty_res["status"] == "INSUFFICIENT_DATA"
    assert empty_res["sampleSize"] == 0

    test_obs = [
        {"slug": "b", "issuePrice": 100, "listingPrice": 115, "listingDate": "2026-02-10", "featureCutoffDate": "2026-02-05", "gmpAtClose": 10},
        {"slug": "a", "issuePrice": 100, "listingPrice": 90, "listingDate": "2026-01-10", "featureCutoffDate": "2026-01-05"},
        {"slug": "c", "issuePrice": 200, "listingPrice": 260, "listingDate": "2026-03-10", "featureCutoffDate": "2026-03-08"},
    ]
    res = run_chronological_backtest(test_obs)
    assert res["status"] == "COMPLETED"
    assert res["leakageCheckPassed"] is True
    assert res["dateRange"] == {"from": "2026-01-10", "to": "2026-03-10"}
    assert res["sampleSize"] == 3

    leaked = run_chronological_backtest([
        {"slug": "leak", "issuePrice": 100, "listingPrice": 120, "listingDate": "2026-01-10", "featureCutoffDate": "2026-01-12"}
    ])
    assert leaked["leakageCheckPassed"] is False


def test_sector_aggregation_excludes_fixtures_by_default():
    recs = [
        {"slug": "official-1", "industry": "Healthcare", "category": "MAINBOARD", "issueSize": 500, "peRatio": 30, "isDevelopmentFixture": False},
        {"slug": "fixture-1", "industry": "Healthcare", "category": "MAINBOARD", "issueSize": 1100, "peRatio": 40, "isDevelopmentFixture": True},
    ]
    without_fix = aggregate_sectors(recs, include_fixtures=False)
    assert without_fix["totalEligibleRecords"] == 1
    assert without_fix["excludedFixtureCount"] == 1
    assert without_fix["sectors"][0]["totalIssueSizeCr"] == 500.0

    with_fix = aggregate_sectors(recs, include_fixtures=True)
    assert with_fix["totalEligibleRecords"] == 2


def test_stage10_fastapi_endpoints():
    r1 = client.post("/analytics/anomalies/detect", json={"slug": "x", "freshIssuePct": 10})
    assert r1.status_code == 200 and r1.json()["data"]["count"] == 1
    r2 = client.post("/analytics/scoring/explain", json={"slug": "x"})
    assert r2.status_code == 200 and len(r2.json()["data"]["dimensions"]) == 7
    r3 = client.post("/analytics/backtesting/run", json={"observations": []})
    assert r3.status_code == 200 and r3.json()["data"]["status"] == "INSUFFICIENT_DATA"
    r4 = client.post("/analytics/sectors/analyze", json={"records": []})
    assert r4.status_code == 200
