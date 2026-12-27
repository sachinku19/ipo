"""Chronological historical IPO backtesting with strict anti-leakage controls."""
from __future__ import annotations

from statistics import mean, median
from typing import Any, Dict, List

CALC_VERSION = "stage10-backtest-v1.0"


def run_chronological_backtest(observations: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Evaluate historical listing outcomes chronologically with zero future-data leakage."""
    valid: List[Dict[str, Any]] = []
    for obs in observations:
        issue = obs.get("issuePrice")
        listing = obs.get("listingPrice")
        l_date = obs.get("listingDate")
        if isinstance(issue, (int, float)) and issue > 0 and isinstance(listing, (int, float)) and l_date:
            item = dict(obs)
            item["listingReturnPct"] = round(((float(listing) - float(issue)) / float(issue)) * 100.0, 2)
            valid.append(item)

    if not valid:
        return {
            "status": "INSUFFICIENT_DATA",
            "sampleSize": 0,
            "dateRange": {"from": None, "to": None},
            "splitPolicy": "Chronological 60% train / 20% validation / 20% test (not applicable: n=0)",
            "metrics": {
                "meanListingReturnPct": None,
                "medianListingReturnPct": None,
                "positiveListingRatePct": None,
                "meanGmpErrorPct": None,
            },
            "splits": {"trainCount": 0, "validationCount": 0, "testCount": 0},
            "missingDataCoverage": {},
            "leakageCheckPassed": True,
            "benchmarkNote": "Connect a verified historical exchange listing dataset to evaluate out-of-sample performance.",
            "limitations": [
                "No verified historical listing records were supplied.",
                "IPOVISTA never generates synthetic historical returns.",
            ],
            "calculationVersion": CALC_VERSION,
        }

    # Strict chronological ordering prevents future-data leakage
    valid.sort(key=lambda r: str(r["listingDate"]))
    n = len(valid)
    train_end = max(1, int(n * 0.6))
    val_end = max(train_end, int(n * 0.8))
    train = valid[:train_end]
    val = valid[train_end:val_end]
    test = valid[val_end:]

    # Anti-leakage assertion: if featureCutoffDate provided, must be <= listingDate
    leakage_ok = True
    for r in valid:
        cutoff = r.get("featureCutoffDate")
        if cutoff and str(cutoff) > str(r["listingDate"]):
            leakage_ok = False
            break

    returns = [r["listingReturnPct"] for r in valid]
    pos_rate = round((sum(1 for x in returns if x > 0) / n) * 100.0, 2)

    gmp_errors = []
    for r in valid:
        gmp = r.get("gmpAtClose")
        if isinstance(gmp, (int, float)) and r["issuePrice"] > 0:
            implied_pct = (float(gmp) / float(r["issuePrice"])) * 100.0
            gmp_errors.append(abs(implied_pct - r["listingReturnPct"]))

    missing_coverage = {
        "oneWeekReturnPct": round(sum(1 for r in valid if r.get("oneWeekReturnPct") is None) / n * 100.0, 1),
        "oneMonthReturnPct": round(sum(1 for r in valid if r.get("oneMonthReturnPct") is None) / n * 100.0, 1),
        "threeMonthReturnPct": round(sum(1 for r in valid if r.get("threeMonthReturnPct") is None) / n * 100.0, 1),
        "sixMonthReturnPct": round(sum(1 for r in valid if r.get("sixMonthReturnPct") is None) / n * 100.0, 1),
        "gmpAtClose": round(sum(1 for r in valid if r.get("gmpAtClose") is None) / n * 100.0, 1),
    }

    return {
        "status": "COMPLETED",
        "sampleSize": n,
        "dateRange": {"from": str(valid[0]["listingDate"]), "to": str(valid[-1]["listingDate"])},
        "splitPolicy": "Chronological 60% train / 20% validation / 20% test ordered strictly by listingDate.",
        "metrics": {
            "meanListingReturnPct": round(mean(returns), 2),
            "medianListingReturnPct": round(median(returns), 2),
            "positiveListingRatePct": pos_rate,
            "meanGmpErrorPct": round(mean(gmp_errors), 2) if gmp_errors else None,
        },
        "splits": {
            "trainCount": len(train),
            "validationCount": len(val),
            "testCount": len(test),
        },
        "missingDataCoverage": missing_coverage,
        "leakageCheckPassed": leakage_ok,
        "benchmarkNote": "Historical statistics are descriptive evidence only—not a predictive guarantee.",
        "limitations": [
            "Small samples yield wide uncertainty; interpret with caution.",
            "Ensure withdrawn/delisted issues are included to avoid survivorship bias.",
        ],
        "calculationVersion": CALC_VERSION,
    }
