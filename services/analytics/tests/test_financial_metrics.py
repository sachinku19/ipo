from app.engines.financial_metrics import safe_growth_pct, safe_margin_pct, safe_pe_ratio
from app.schemas.metrics import FinancialMetricsInput
from app.services.calculation_service import compute_financial_metrics


def test_growth_valid():
    assert safe_growth_pct(120, 100) == 20.0
    assert safe_growth_pct(80, 100) == -20.0


def test_growth_handles_zero_and_missing():
    assert safe_growth_pct(100, 0) is None
    assert safe_growth_pct(100, -50) is None
    assert safe_growth_pct(None, 100) is None
    assert safe_growth_pct(100, None) is None


def test_margins_handle_division_by_zero():
    assert safe_margin_pct(25, 100) == 25.0
    assert safe_margin_pct(25, 0) is None
    assert safe_margin_pct(None, 100) is None


def test_pe_ratio_validation():
    assert safe_pe_ratio(500, 20) == 25.0
    assert safe_pe_ratio(500, 0) is None
    assert safe_pe_ratio(500, -4) is None
    assert safe_pe_ratio(None, 20) is None


def test_service_output_shape():
    out = compute_financial_metrics(
        FinancialMetricsInput(
            ipo_id="test-ipo",
            financial_year="FY2025",
            revenue=150.0,
            previous_revenue=100.0,
            ebitda=30.0,
            profit_after_tax=15.0,
            previous_profit_after_tax=0.0,
            share_price=400.0,
            eps=16.0,
        )
    )
    assert out.revenue_growth_pct == 50.0
    assert out.profit_growth_pct is None
    assert out.ebitda_margin_pct == 20.0
    assert out.net_profit_margin_pct == 10.0
    assert out.pe_ratio == 25.0
    assert len(out.notes) == 1
