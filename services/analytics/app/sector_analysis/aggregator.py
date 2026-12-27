"""Deterministic sector-level IPO aggregation for Stage 10."""
from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone
from statistics import mean
from typing import Any, Dict, List


def aggregate_sectors(records: List[Dict[str, Any]], include_fixtures: bool = False) -> Dict[str, Any]:
    excluded_fixtures = 0
    buckets: Dict[str, List[Dict[str, Any]]] = defaultdict(list)

    for rec in records:
        if rec.get("isDevelopmentFixture") and not include_fixtures:
            excluded_fixtures += 1
            continue
        sector = str(rec.get("industry") or "Unclassified").strip() or "Unclassified"
        buckets[sector].append(rec)

    sectors = []
    for sector, items in sorted(buckets.items(), key=lambda kv: len(kv[1]), reverse=True):
        sizes = [float(x["issueSize"]) for x in items if isinstance(x.get("issueSize"), (int, float)) and x["issueSize"] > 0]
        pes = [float(x["peRatio"]) for x in items if isinstance(x.get("peRatio"), (int, float)) and x["peRatio"] > 0]
        subs = [float(x["subscriptionTotal"]) for x in items if isinstance(x.get("subscriptionTotal"), (int, float))]
        gains = [float(x["listingGainPct"]) for x in items if isinstance(x.get("listingGainPct"), (int, float))]
        sectors.append({
            "sector": sector,
            "ipoCount": len(items),
            "mainboardCount": sum(1 for x in items if x.get("category") == "MAINBOARD"),
            "smeCount": sum(1 for x in items if x.get("category") == "SME"),
            "totalIssueSizeCr": round(sum(sizes), 2) if sizes else None,
            "averageIssueSizeCr": round(mean(sizes), 2) if sizes else None,
            "averagePeRatio": round(mean(pes), 2) if pes else None,
            "averageSubscriptionTotal": round(mean(subs), 2) if subs else None,
            "averageListingGainPct": round(mean(gains), 2) if gains else None,
            "includedSlugs": [str(x.get("slug", "")) for x in items],
        })

    return {
        "periodNote": "All eligible records currently present in the dataset.",
        "totalEligibleRecords": sum(len(v) for v in buckets.values()),
        "excludedFixtureCount": excluded_fixtures,
        "sectors": sectors,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "limitations": [
            "Development fixtures are excluded by default unless explicitly requested.",
            "Sector averages require valid numeric observations; missing fields are omitted rather than zero-filled.",
        ],
    }
