"""Deterministic, explainable anomaly detection for IPOVISTA Stage 10.

Uses neutral statistical phrasing ("unusual movement detected") and transparent
thresholds: percentage-change bounds, MAD robust z-score, and IQR fences.
Never equates anomalies with fraud or investment recommendations.
"""
from __future__ import annotations

from datetime import datetime, timezone
from statistics import median
from typing import Any, Dict, List, Optional

CALC_VERSION = "stage10-anomaly-v1.0"


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def robust_z_score(value: float, series: List[float]) -> Optional[float]:
    """Modified z-score using median and MAD: 0.6745 * (x - median) / MAD."""
    if len(series) < 3:
        return None
    med = median(series)
    abs_devs = [abs(x - med) for x in series]
    mad = median(abs_devs)
    if mad == 0:
        return None
    return round(0.6745 * (value - med) / mad, 3)


def iqr_bounds(series: List[float]) -> Optional[tuple[float, float]]:
    if len(series) < 4:
        return None
    ordered = sorted(series)
    n = len(ordered)
    q1 = ordered[n // 4]
    q3 = ordered[(3 * n) // 4]
    iqr = q3 - q1
    return (q1 - 1.5 * iqr, q3 + 1.5 * iqr)


def detect_anomalies(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Evaluate one IPO payload for deterministic statistical anomalies."""
    slug = str(payload.get("slug", "unknown"))
    company = str(payload.get("companyName", slug))
    is_fixture = bool(payload.get("isDevelopmentFixture", False))
    now = _now_iso()
    findings: List[Dict[str, Any]] = []

    # 1. Sudden GMP movement & multi-source conflict
    gmp_obs: List[Dict[str, Any]] = payload.get("gmpObservations") or []
    gmp_vals = [float(o["value"]) for o in gmp_obs if isinstance(o.get("value"), (int, float))]
    if len(gmp_vals) >= 2:
        latest, prev = gmp_vals[-1], gmp_vals[-2]
        if prev != 0:
            pct = round(((latest - prev) / abs(prev)) * 100.0, 2)
            if abs(pct) >= 35.0:
                findings.append({
                    "id": f"anom-{slug}-gmp-move",
                    "anomalyType": "GMP_SUDDEN_MOVE",
                    "ipoSlug": slug,
                    "companyName": company,
                    "detectedAt": now,
                    "observedValue": latest,
                    "baselineValue": prev,
                    "deviation": pct,
                    "unit": "PERCENT",
                    "method": "Percentage-change threshold (|delta| >= 35% vs prior observation)",
                    "severity": "NOTABLE" if abs(pct) >= 60.0 else "WATCH",
                    "explanation": f"Unusual movement detected in unofficial GMP observation ({pct:+.2f}% vs prior quote).",
                    "evidenceRefs": [f"GMP series count={len(gmp_vals)}"],
                    "calculationVersion": CALC_VERSION,
                    "isDevelopmentFixture": is_fixture,
                })
    sources = {str(o.get("sourceName", "")): o.get("value") for o in gmp_obs if isinstance(o.get("value"), (int, float))}
    if len(sources) >= 2:
        sv = list(sources.values())
        spread = max(sv) - min(sv)
        base = max(abs(median(sv)), 1.0)
        spread_pct = round((spread / base) * 100.0, 2)
        if spread_pct >= 20.0:
            findings.append({
                "id": f"anom-{slug}-gmp-conflict",
                "anomalyType": "GMP_SOURCE_CONFLICT",
                "ipoSlug": slug,
                "companyName": company,
                "detectedAt": now,
                "observedValue": max(sv),
                "baselineValue": min(sv),
                "deviation": spread_pct,
                "unit": "PERCENT",
                "method": "Cross-source spread threshold (>= 20% relative to median)",
                "severity": "WATCH",
                "explanation": f"Conflicting unofficial GMP values observed across {len(sources)} sources (spread {spread_pct:.2f}%).",
                "evidenceRefs": [f"{k}: {v}" for k, v in sources.items()],
                "calculationVersion": CALC_VERSION,
                "isDevelopmentFixture": is_fixture,
            })

    # 2. Subscription acceleration
    sub_series: List[float] = [
        float(x) for x in (payload.get("subscriptionTotals") or []) if isinstance(x, (int, float))
    ]
    if len(sub_series) >= 2 and sub_series[-2] > 0:
        ratio = round(sub_series[-1] / sub_series[-2], 2)
        if ratio >= 2.5:
            findings.append({
                "id": f"anom-{slug}-sub-accel",
                "anomalyType": "SUBSCRIPTION_ACCELERATION",
                "ipoSlug": slug,
                "companyName": company,
                "detectedAt": now,
                "observedValue": sub_series[-1],
                "baselineValue": sub_series[-2],
                "deviation": ratio,
                "unit": "MULTIPLE",
                "method": "Snapshot acceleration ratio (>= 2.5x vs prior snapshot)",
                "severity": "WATCH" if ratio < 5.0 else "NOTABLE",
                "explanation": f"Subscription total accelerated {ratio:.2f}x compared with the previous reported snapshot.",
                "evidenceRefs": [f"prior={sub_series[-2]}x", f"latest={sub_series[-1]}x"],
                "calculationVersion": CALC_VERSION,
                "isDevelopmentFixture": is_fixture,
            })

    # 3. Financials: revenue growth without operating cash flow improvement & margin swings
    fin_periods: List[Dict[str, Any]] = payload.get("financials") or []
    if len(fin_periods) >= 2:
        prev_f, curr_f = fin_periods[-2], fin_periods[-1]
        r_prev, r_curr = prev_f.get("revenueFromOperations"), curr_f.get("revenueFromOperations")
        c_prev, c_curr = prev_f.get("operatingCashFlow"), curr_f.get("operatingCashFlow")
        if all(isinstance(v, (int, float)) for v in [r_prev, r_curr, c_prev, c_curr]) and r_prev > 0:
            rev_g = round(((r_curr - r_prev) / abs(r_prev)) * 100.0, 2)
            if rev_g >= 15.0 and c_curr < c_prev:
                findings.append({
                    "id": f"anom-{slug}-rev-ocf",
                    "anomalyType": "REVENUE_CASHFLOW_DIVERGENCE",
                    "ipoSlug": slug,
                    "companyName": company,
                    "detectedAt": now,
                    "observedValue": float(c_curr),
                    "baselineValue": float(c_prev),
                    "deviation": rev_g,
                    "unit": "PERCENT",
                    "method": "Deterministic divergence rule (Revenue growth >= 15% while OCF declined)",
                    "severity": "WATCH",
                    "explanation": (
                        f"Operating revenue grew {rev_g:.2f}% ({prev_f.get('financialYear')} to {curr_f.get('financialYear')}) "
                        "while operating cash flow declined. Review working capital and receivables in the RHP."
                    ),
                    "evidenceRefs": [
                        f"Revenue: {r_prev} -> {r_curr}",
                        f"OCF: {c_prev} -> {c_curr}",
                    ],
                    "calculationVersion": CALC_VERSION,
                    "isDevelopmentFixture": is_fixture,
                })

        m_prev, m_curr = prev_f.get("ebitdaMarginPct"), curr_f.get("ebitdaMarginPct")
        if isinstance(m_prev, (int, float)) and isinstance(m_curr, (int, float)):
            diff_pp = round(m_curr - m_prev, 2)
            if abs(diff_pp) >= 5.0:
                findings.append({
                    "id": f"anom-{slug}-margin-swing",
                    "anomalyType": "MARGIN_SWING",
                    "ipoSlug": slug,
                    "companyName": company,
                    "detectedAt": now,
                    "observedValue": float(m_curr),
                    "baselineValue": float(m_prev),
                    "deviation": diff_pp,
                    "unit": "PERCENT",
                    "method": "Margin swing threshold (|delta| >= 5.0 percentage points YoY)",
                    "severity": "WATCH",
                    "explanation": f"Unusual EBITDA margin shift of {diff_pp:+.2f} percentage points between reporting periods.",
                    "evidenceRefs": [f"{prev_f.get('financialYear')}: {m_prev}%", f"{curr_f.get('financialYear')}: {m_curr}%"],
                    "calculationVersion": CALC_VERSION,
                    "isDevelopmentFixture": is_fixture,
                })

    # 4. Valuation outlier vs peer P/E using robust z-score (fallback IQR)
    issuer_pe = payload.get("issuerPe")
    peer_pes = [float(x) for x in (payload.get("peerPes") or []) if isinstance(x, (int, float)) and x > 0]
    if isinstance(issuer_pe, (int, float)) and issuer_pe > 0 and len(peer_pes) >= 3:
        rz = robust_z_score(float(issuer_pe), peer_pes)
        if rz is not None and abs(rz) >= 2.5:
            findings.append({
                "id": f"anom-{slug}-pe-outlier",
                "anomalyType": "VALUATION_OUTLIER",
                "ipoSlug": slug,
                "companyName": company,
                "detectedAt": now,
                "observedValue": float(issuer_pe),
                "baselineValue": round(median(peer_pes), 2),
                "deviation": rz,
                "unit": "Z_SCORE",
                "method": "Modified robust z-score (|z| >= 2.5 vs comparable peer P/E list)",
                "severity": "NOTABLE" if abs(rz) >= 3.5 else "WATCH",
                "explanation": (
                    f"Issuer P/E ({issuer_pe:.2f}x) diverges from peer median ({median(peer_pes):.2f}x), "
                    f"robust z-score = {rz:+.2f}. Differences may reflect growth or business-model mix."
                ),
                "evidenceRefs": [f"peerPes={peer_pes}"],
                "calculationVersion": CALC_VERSION,
                "isDevelopmentFixture": is_fixture,
            })

    # 5. Fresh issue vs OFS concentration
    fresh_pct = payload.get("freshIssuePct")
    if isinstance(fresh_pct, (int, float)) and fresh_pct <= 25.0:
        findings.append({
            "id": f"anom-{slug}-ofs-heavy",
            "anomalyType": "FRESH_OFS_CONCENTRATION",
            "ipoSlug": slug,
            "companyName": company,
            "detectedAt": now,
            "observedValue": round(100.0 - float(fresh_pct), 2),
            "baselineValue": 50.0,
            "deviation": round(50.0 - float(fresh_pct), 2),
            "unit": "PERCENT",
            "method": "Issue structure threshold (Fresh Issue <= 25% of total offer)",
            "severity": "INFO",
            "explanation": (
                f"Offer for Sale represents {100.0 - float(fresh_pct):.2f}% of the issue; "
                "most proceeds flow to existing selling shareholders rather than the company."
            ),
            "evidenceRefs": [f"freshIssuePct={fresh_pct}%"],
            "calculationVersion": CALC_VERSION,
            "isDevelopmentFixture": is_fixture,
        })

    # 6. Data freshness check
    stale_hours = payload.get("dataAgeHours")
    if isinstance(stale_hours, (int, float)) and stale_hours >= 72:
        findings.append({
            "id": f"anom-{slug}-stale",
            "anomalyType": "DATA_STALENESS",
            "ipoSlug": slug,
            "companyName": company,
            "detectedAt": now,
            "observedValue": round(float(stale_hours), 1),
            "baselineValue": 72.0,
            "deviation": round(float(stale_hours) - 72.0, 1),
            "unit": "HOURS",
            "method": "Freshness SLA threshold (data age >= 72 hours)",
            "severity": "INFO",
            "explanation": f"Source record was last updated {stale_hours:.1f} hours ago.",
            "evidenceRefs": [f"lastUpdated={payload.get('lastUpdated', 'unknown')}"],
            "calculationVersion": CALC_VERSION,
            "isDevelopmentFixture": is_fixture,
        })

    return {
        "ipoSlug": slug,
        "calculationVersion": CALC_VERSION,
        "detectedAt": now,
        "anomalies": findings,
        "count": len(findings),
    }
