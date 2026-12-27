from __future__ import annotations
from typing import Optional


def compare_peers(
    issuer_period: Optional[str],
    peers: list[dict],
) -> dict:
    """Checks period comparability before summarizing peer multiples."""
    mismatched: list[str] = []
    valid_pes: list[float] = []

    for peer in peers:
        p_period = peer.get("reporting_period")
        if issuer_period and p_period and p_period != issuer_period:
            mismatched.append(f"{peer.get('company_name', 'Peer')} ({p_period} vs {issuer_period})")
        pe = peer.get("pe_ratio")
        if isinstance(pe, (int, float)) and pe > 0:
            valid_pes.append(float(pe))

    valid_pes.sort()
    median_pe: Optional[float] = None
    if valid_pes:
        mid = len(valid_pes) // 2
        if len(valid_pes) % 2 == 1:
            median_pe = round(valid_pes[mid], 2)
        else:
            median_pe = round((valid_pes[mid - 1] + valid_pes[mid]) / 2.0, 2)

    return {
        "peer_count": len(peers),
        "peers_with_pe": len(valid_pes),
        "peer_median_pe": median_pe,
        "period_mismatch_warnings": mismatched,
    }
