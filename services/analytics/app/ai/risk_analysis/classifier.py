from __future__ import annotations
import re

RISK_RULES: list[tuple[str, str, list[str], str]] = [
    ("CUSTOMER_CONCENTRATION", "Customer Concentration", [r"top\s+\d+\s+customer", r"customer\s+concentration", r"single\s+customer"], "HIGH"),
    ("SUPPLIER_CONCENTRATION", "Supplier Concentration", [r"single\s+supplier", r"supplier\s+concentration", r"raw\s+material"], "MEDIUM"),
    ("LEGAL", "Legal / Litigation", [r"litigation", r"legal\s+proceeding", r"penalty", r"tax\s+dispute"], "MEDIUM"),
    ("REGULATORY", "Regulatory Risk", [r"regulatory", r"sebi", r"license", r"compliance"], "MEDIUM"),
    ("DEBT_LIQUIDITY", "Debt & Liquidity", [r"borrowings?", r"indebtedness", r"working\s+capital", r"default"], "HIGH"),
    ("GEOGRAPHIC", "Geographic Concentration", [r"single\s+state", r"export", r"geographic", r"currency\s+fluctuat"], "MEDIUM"),
    ("TECHNOLOGY_CYBER", "Technology & Cybersecurity", [r"cyber", r"data\s+breach", r"it\s+system", r"software\s+failure"], "MEDIUM"),
    ("PROMOTER", "Promoter-Related Risk", [r"promoter", r"conflict\s+of\s+interest", r"related[\s-]+party"], "MEDIUM"),
    ("OPERATIONAL", "Operational Risk", [r"plant\s+shutdown", r"supply\s+chain", r"labour", r"disruption"], "MEDIUM"),
]


def classify_risks_from_chunks(chunks: list[dict]) -> list[dict]:
    """
    Transparent rule-based analytical risk extraction.
    Severity labels are analytical heuristics — NOT official company ratings.
    """
    findings: list[dict] = []
    seen_keys: set[str] = set()

    for chunk in chunks:
        text = chunk.get("text", "")
        for cat, title, patterns, severity in RISK_RULES:
            if any(re.search(p, text, re.IGNORECASE) for p in patterns):
                key = f"{cat}-{chunk.get('page_number')}"
                if key in seen_keys:
                    continue
                seen_keys.add(key)
                findings.append({
                    "id": f"risk-{chunk.get('chunk_id')}-{cat.lower()}",
                    "category": cat,
                    "title": title,
                    "explanation": f"Document references keywords related to {title.lower()} on page {chunk.get('page_number')}.",
                    "severity": severity,
                    "severity_reason": f"Analytical heuristic: {cat} clauses commonly impact cash flow, margins, or governance (not an official rating).",
                    "is_analytical_classification": True,
                    "chunk_id": chunk.get("chunk_id"),
                    "document_id": chunk.get("document_id"),
                    "page_number": chunk.get("page_number"),
                    "section": chunk.get("section", "General"),
                    "excerpt": text[:260],
                })
                if len(findings) >= 12:
                    return findings
    return findings
