from fastapi.testclient import TestClient
from app.main import app
from app.engines.growth import profit_growth_pct, revenue_growth_pct
from app.engines.profitability import ebitda_margin_pct, pat_margin_pct
from app.engines.valuation import issue_split_pct, market_cap_cr, price_to_earnings, price_to_sales
from app.engines.leverage import debt_to_equity
from app.engines.cashflow import cashflow_summary
from app.engines.comparison import compare_peers

client = TestClient(app)


def test_anjali_labtech_verified_formulas():
    # Exact test case from Stage 3 spec
    assert price_to_earnings(539, 13.40) == 40.22
    assert price_to_earnings(512, 13.40) == 38.21
    split = issue_split_pct(925, 175, 1100)
    assert split["fresh_issue_pct"] == 84.09
    assert split["ofs_pct"] == 15.91


def test_growth_and_negative_pat_safeguards():
    assert revenue_growth_pct(150, 100) == 50.0
    assert revenue_growth_pct(150, 0) is None
    assert revenue_growth_pct(None, 100) is None
    # Negative prior PAT uses abs(previous) per spec
    assert profit_growth_pct(50, -100) == 150.0
    assert profit_growth_pct(-20, -100) == 80.0
    assert profit_growth_pct(50, 0) is None


def test_margins_leverage_valuation_safeguards():
    assert ebitda_margin_pct(24, 120) == 20.0
    assert ebitda_margin_pct(24, 0) is None
    assert pat_margin_pct(12, 120) == 10.0
    assert debt_to_equity(50, 100) == 0.5
    assert debt_to_equity(50, 0) is None
    assert debt_to_equity(50, -10) is None
    assert price_to_earnings(500, -5) is None
    assert price_to_sales(500, 100) == 5.0
    assert price_to_sales(500, 0) is None
    assert market_cap_cr(500, 2.5) == 1250.0


def test_cashflow_and_peer_period_mismatch():
    cf = cashflow_summary(40, -15, -5, ebitda=50)
    assert cf["net_cash_change"] == 20.0
    assert cf["ocf_to_ebitda_pct"] == 80.0

    comp = compare_peers(
        "FY25",
        [
            {"company_name": "Peer A", "reporting_period": "FY25", "pe_ratio": 30},
            {"company_name": "Peer B", "reporting_period": "FY24", "pe_ratio": 50},
        ],
    )
    assert comp["peer_median_pe"] == 40.0
    assert len(comp["period_mismatch_warnings"]) == 1


def test_analysis_endpoints():
    fin_res = client.post(
        "/api/v1/analysis/financials",
        json={
            "company_id": "anjali-labtech-ipo",
            "fresh_issue": 925,
            "offer_for_sale": 175,
            "total_issue_size": 1100,
            "periods": [
                {
                    "financial_year": "FY25",
                    "revenue": 100,
                    "previous_revenue": 80,
                    "ebitda": 20,
                    "pat": 10,
                    "previous_pat": 8,
                    "borrowings": 25,
                    "net_worth": 100,
                }
            ],
        },
    )
    assert fin_res.status_code == 200
    body = fin_res.json()["data"]
    assert body["fresh_issue_pct"] == 84.09
    assert body["ofs_pct"] == 15.91
    assert body["periods"][0]["revenue_growth_pct"] == 25.0
    assert body["periods"][0]["debt_to_equity"] == 0.25

    val_res = client.post(
        "/api/v1/analysis/valuation",
        json={"company_id": "anjali-labtech-ipo", "issue_price": 539, "eps": 13.40},
    )
    assert val_res.status_code == 200
    assert val_res.json()["data"]["pe_ratio"] == 40.22
