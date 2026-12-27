"""Transparent, 7-dimension explainable IPO research scoring for Stage 10.

Never produces an unexplained single buy/sell score. Returns INSUFFICIENT_DATA
whenever required inputs are missing rather than manufacturing numbers.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List

CALC_VERSION = "stage10-scoring-v1.0"


def _clamp(val: float) -> int:
    return int(round(max(0.0, min(100.0, val))))


def compute_explainable_scores(payload: Dict[str, Any]) -> Dict[str, Any]:
    slug = str(payload.get("slug", "unknown"))
    company = str(payload.get("companyName", slug))
    fins: List[Dict[str, Any]] = payload.get("financials") or []
    latest_fin = fins[-1] if fins else {}
    prev_fin = fins[-2] if len(fins) >= 2 else {}
    dimensions: List[Dict[str, Any]] = []

    # 1. Financial Strength
    rev_curr, rev_prev = latest_fin.get("revenueFromOperations"), prev_fin.get("revenueFromOperations")
    pat_margin = latest_fin.get("patMarginPct")
    ebitda_margin = latest_fin.get("ebitdaMarginPct")
    missing_fin = []
    if not isinstance(pat_margin, (int, float)):
        missing_fin.append("patMarginPct")
    if not isinstance(ebitda_margin, (int, float)):
        missing_fin.append("ebitdaMarginPct")
    if isinstance(pat_margin, (int, float)) and isinstance(ebitda_margin, (int, float)):
        score = _clamp(40 + min(30, max(-20, ebitda_margin * 1.2)) + min(30, max(-20, pat_margin * 2.0)))
        dimensions.append({
            "dimension": "FINANCIAL_STRENGTH",
            "label": "Financial Strength",
            "status": "AVAILABLE",
            "score": score,
            "methodology": "40 base + bounded EBITDA margin contribution (max 30) + bounded PAT margin contribution (max 30).",
            "inputsUsed": [
                {"metric": "EBITDA Margin (%)", "value": ebitda_margin},
                {"metric": "PAT Margin (%)", "value": pat_margin},
            ],
            "missingInputs": missing_fin,
            "weightNote": "Standalone indicator; never merged into a buy/sell verdict.",
            "explanation": f"Derived from reported EBITDA margin ({ebitda_margin:.2f}%) and PAT margin ({pat_margin:.2f}%).",
            "limitations": "Does not account for cyclicality, capital intensity, or one-time income.",
        })
    else:
        dimensions.append({
            "dimension": "FINANCIAL_STRENGTH",
            "label": "Financial Strength",
            "status": "INSUFFICIENT_DATA",
            "score": None,
            "methodology": "Requires reported EBITDA margin and PAT margin.",
            "inputsUsed": [],
            "missingInputs": missing_fin or ["financialStatements"],
            "weightNote": "Standalone indicator.",
            "explanation": "Insufficient data: profitability margins are not yet available.",
            "limitations": "IPOVISTA never manufactures scores when source financials are missing.",
        })

    # 2. Business Fundamentals (growth & operating cash flow)
    ocf = latest_fin.get("operatingCashFlow")
    if isinstance(rev_curr, (int, float)) and isinstance(rev_prev, (int, float)) and rev_prev > 0:
        rev_growth = round(((rev_curr - rev_prev) / abs(rev_prev)) * 100.0, 2)
        ocf_bonus = 20 if isinstance(ocf, (int, float)) and ocf > 0 else 0
        score = _clamp(40 + min(40, max(-30, rev_growth)) + ocf_bonus)
        dimensions.append({
            "dimension": "BUSINESS_FUNDAMENTALS",
            "label": "Business Fundamentals",
            "status": "AVAILABLE",
            "score": score,
            "methodology": "40 base + YoY revenue growth (bounded -30 to +40) + 20 if reported operating cash flow > 0.",
            "inputsUsed": [
                {"metric": "YoY Revenue Growth (%)", "value": rev_growth},
                {"metric": "Operating Cash Flow", "value": ocf},
            ],
            "missingInputs": [] if isinstance(ocf, (int, float)) else ["operatingCashFlow"],
            "weightNote": "Standalone indicator.",
            "explanation": f"Top-line grew {rev_growth:+.2f}% YoY with {'positive' if ocf_bonus else 'missing/non-positive'} operating cash flow.",
            "limitations": "Single-period growth may not represent sustainable multi-year performance.",
        })
    else:
        dimensions.append({
            "dimension": "BUSINESS_FUNDAMENTALS",
            "label": "Business Fundamentals",
            "status": "INSUFFICIENT_DATA",
            "score": None,
            "methodology": "Requires at least two financial periods with positive base revenue.",
            "inputsUsed": [],
            "missingInputs": ["twoPeriodRevenue"],
            "weightNote": "Standalone indicator.",
            "explanation": "Insufficient data: multi-period revenue disclosures are unavailable.",
            "limitations": "Cannot evaluate top-line trend from fewer than two periods.",
        })

    # 3. Valuation Context
    issuer_pe = payload.get("issuerPe")
    peer_pes = [float(x) for x in (payload.get("peerPes") or []) if isinstance(x, (int, float)) and x > 0]
    if isinstance(issuer_pe, (int, float)) and issuer_pe > 0 and peer_pes:
        peer_avg = sum(peer_pes) / len(peer_pes)
        ratio = issuer_pe / peer_avg
        score = _clamp(100 - max(0, (ratio - 0.8) * 50))
        dimensions.append({
            "dimension": "VALUATION_CONTEXT",
            "label": "Valuation Context",
            "status": "AVAILABLE",
            "score": score,
            "methodology": "Relative P/E position vs comparable peer mean (lower P/E yields higher score; purely descriptive).",
            "inputsUsed": [
                {"metric": "Issuer P/E", "value": round(issuer_pe, 2)},
                {"metric": "Peer Mean P/E", "value": round(peer_avg, 2)},
            ],
            "missingInputs": [],
            "weightNote": "Descriptive only—lower P/E does not imply undervaluation.",
            "explanation": f"Issuer trades at {ratio:.2f}x the average P/E of {len(peer_pes)} comparable peers.",
            "limitations": "Peer mix, growth rate, and accounting differences are not adjusted.",
        })
    else:
        dimensions.append({
            "dimension": "VALUATION_CONTEXT",
            "label": "Valuation Context",
            "status": "INSUFFICIENT_DATA",
            "score": None,
            "methodology": "Requires positive issuer P/E and at least one verified peer P/E.",
            "inputsUsed": [{"metric": "Issuer P/E", "value": issuer_pe}],
            "missingInputs": ["peerPes"] if not peer_pes else ["issuerPe"],
            "weightNote": "Descriptive only.",
            "explanation": "Insufficient data: comparable peer valuations are unavailable.",
            "limitations": "Single-company P/E cannot establish relative valuation context alone.",
        })

    # 4. IPO Structure
    fresh_pct = payload.get("freshIssuePct")
    if isinstance(fresh_pct, (int, float)):
        dimensions.append({
            "dimension": "IPO_STRUCTURE",
            "label": "IPO Structure",
            "status": "AVAILABLE",
            "score": _clamp(fresh_pct),
            "methodology": "Equals disclosed Fresh Issue percentage of total issue size (0–100%).",
            "inputsUsed": [{"metric": "Fresh Issue (%)", "value": round(fresh_pct, 2)}],
            "missingInputs": [],
            "weightNote": "Measures share of proceeds entering the company balance sheet, not offer quality.",
            "explanation": f"{fresh_pct:.2f}% of proceeds enter the company as Fresh Issue; remainder is OFS.",
            "limitations": "An OFS can be entirely normal for mature businesses or PE exits.",
        })
    else:
        dimensions.append({
            "dimension": "IPO_STRUCTURE",
            "label": "IPO Structure",
            "status": "INSUFFICIENT_DATA",
            "score": None,
            "methodology": "Requires total issue size and Fresh Issue breakdown.",
            "inputsUsed": [],
            "missingInputs": ["freshIssuePct"],
            "weightNote": "Standalone indicator.",
            "explanation": "Insufficient data: Fresh Issue vs OFS split is unavailable.",
            "limitations": "Do not assume proceeds are fresh capital without RHP verification.",
        })

    # 5. Market Demand
    sub_total = payload.get("subscriptionTotal")
    if isinstance(sub_total, (int, float)) and sub_total >= 0:
        score = _clamp(min(100.0, (sub_total / 50.0) * 100.0))
        dimensions.append({
            "dimension": "MARKET_DEMAND",
            "label": "Market Demand",
            "status": "AVAILABLE",
            "score": score,
            "methodology": "Linear scale of total reported subscription multiple capped at 50x = 100.",
            "inputsUsed": [{"metric": "Total Subscription (x)", "value": round(sub_total, 2)}],
            "missingInputs": [],
            "weightNote": "Reflects bidding intensity only, not business quality or listing guarantee.",
            "explanation": f"Total reported demand stands at {sub_total:.2f}x shares offered.",
            "limitations": "High demand reduces retail allotment probability and can reverse on listing.",
        })
    else:
        dimensions.append({
            "dimension": "MARKET_DEMAND",
            "label": "Market Demand",
            "status": "INSUFFICIENT_DATA",
            "score": None,
            "methodology": "Requires reported subscription multiple.",
            "inputsUsed": [],
            "missingInputs": ["subscriptionTotal"],
            "weightNote": "Standalone indicator.",
            "explanation": "Insufficient data: subscription demand snapshots are unavailable.",
            "limitations": "Demand is only available once bidding opens and data is reported.",
        })

    # 6. Risk Disclosures
    risk_count = payload.get("riskDisclosureCount")
    if isinstance(risk_count, int) and risk_count > 0:
        dimensions.append({
            "dimension": "RISK_DISCLOSURES",
            "label": "Risk Disclosure Coverage",
            "status": "AVAILABLE",
            "score": _clamp(min(100, risk_count * 15)),
            "methodology": "Reflects structured disclosure coverage indexed (15 pts per documented risk item, capped at 100).",
            "inputsUsed": [{"metric": "Indexed Risk Disclosures", "value": risk_count}],
            "missingInputs": [],
            "weightNote": "Higher value means better disclosure coverage, NOT lower business risk.",
            "explanation": f"{risk_count} structured risk disclosures linked with source document references.",
            "limitations": "Read full RHP Risk Factors section for materiality and litigation details.",
        })
    else:
        dimensions.append({
            "dimension": "RISK_DISCLOSURES",
            "label": "Risk Disclosure Coverage",
            "status": "INSUFFICIENT_DATA",
            "score": None,
            "methodology": "Requires extracted or curated risk disclosures.",
            "inputsUsed": [],
            "missingInputs": ["riskDisclosures"],
            "weightNote": "Coverage metric only.",
            "explanation": "Insufficient data: structured risk disclosures have not been indexed yet.",
            "limitations": "Absence of indexed risks does not imply absence of business risk.",
        })

    # 7. Data Reliability
    verified = payload.get("verificationStatus") == "VERIFIED"
    is_fixture = bool(payload.get("isDevelopmentFixture", False))
    rel_score = 90 if verified and not is_fixture else (55 if not is_fixture else 25)
    dimensions.append({
        "dimension": "DATA_RELIABILITY",
        "label": "Data Reliability",
        "status": "AVAILABLE",
        "score": rel_score,
        "methodology": "90 for verified official filing; 55 for pending/unverified provider record; 25 for dev fixture.",
        "inputsUsed": [
            {"metric": "Verification Status", "value": payload.get("verificationStatus", "UNVERIFIED")},
            {"metric": "Development Fixture", "value": "Yes" if is_fixture else "No"},
        ],
        "missingInputs": [],
        "weightNote": "Indicates provenance maturity.",
        "explanation": (
            "Development fixture — excluded from official statistics."
            if is_fixture
            else f"Record verification status is {payload.get('verificationStatus', 'UNVERIFIED')}."
        ),
        "limitations": "Verify critical numbers against the final RHP/SEBI filing before deciding.",
    })

    return {
        "ipoSlug": slug,
        "companyName": company,
        "calculationVersion": CALC_VERSION,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "disclaimer": "Independent analytical dimensions only—never a combined buy/sell rating or investment advice.",
        "dimensions": dimensions,
    }
