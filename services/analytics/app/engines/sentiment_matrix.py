from __future__ import annotations
from typing import Optional


def evaluate_sentiment_matrix(
    gmp_pct: Optional[float],
    total_subscription: Optional[float],
    high_gmp_threshold: float = 15.0,
    high_sub_threshold: float = 10.0,
) -> dict:
    """
    Descriptive combination of unofficial GMP observation % and reported subscription multiple.
    Never derives a numerical probability or investment recommendation.
    """
    gmp_level = (
        "UNAVAILABLE"
        if gmp_pct is None
        else "HIGH"
        if gmp_pct >= high_gmp_threshold
        else "LOW"
    )
    sub_level = (
        "UNAVAILABLE"
        if total_subscription is None
        else "HIGH"
        if total_subscription >= high_sub_threshold
        else "LOW"
    )

    if gmp_level == "UNAVAILABLE" or sub_level == "UNAVAILABLE":
        return {
            "gmp_level": gmp_level,
            "subscription_level": sub_level,
            "quadrant": "INSUFFICIENT_DATA",
            "summary": "Both an available GMP observation and a reported subscription multiple are required to place an IPO in the descriptive matrix.",
            "caveat": "Descriptive view only — never a probability of listing gains or investment advice.",
        }

    if gmp_level == "HIGH" and sub_level == "HIGH":
        quadrant = "HIGH_GMP_HIGH_SUB"
        summary = "Both unofficial sentiment and reported subscription demand are elevated. Neither guarantees listing gains."
    elif gmp_level == "HIGH" and sub_level == "LOW":
        quadrant = "HIGH_GMP_LOW_SUB"
        summary = "Unofficial sentiment and actual subscription participation differ."
    elif gmp_level == "LOW" and sub_level == "HIGH":
        quadrant = "LOW_GMP_HIGH_SUB"
        summary = "Strong subscription demand does not necessarily imply strong unofficial market sentiment."
    else:
        quadrant = "LOW_GMP_LOW_SUB"
        summary = "Both observed indicators are relatively weak, subject to data freshness and context."

    return {
        "gmp_level": gmp_level,
        "subscription_level": sub_level,
        "quadrant": quadrant,
        "summary": summary,
        "caveat": "Descriptive combination only — never a numerical probability of listing gains or investment recommendation.",
    }
