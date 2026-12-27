from __future__ import annotations
from app.ai.validation.prompt_guard import detect_prompt_injection


def chunk_pages(
    document_id: str,
    pages: list[dict],
    max_chars: int = 900,
    overlap_chars: int = 120,
) -> list[dict]:
    """Splits page text into overlapping evidence chunks preserving exact page & section refs."""
    chunks: list[dict] = []
    for p in pages:
        text = (p.get("text") or "").strip()
        if not text:
            continue
        page_num = int(p["page_number"])
        section = str(p.get("section") or "General")

        start = 0
        seq = 0
        while start < len(text):
            end = min(len(text), start + max_chars)
            snippet = text[start:end].strip()
            if snippet:
                seq += 1
                inj = detect_prompt_injection(snippet)
                chunks.append({
                    "chunk_id": f"{document_id}-p{page_num}-c{seq}",
                    "document_id": document_id,
                    "page_number": page_num,
                    "section": section,
                    "text": snippet,
                    "confidence": 0.9 if not inj["flagged"] else 0.5,
                    "injection_flagged": inj["flagged"],
                    "injection_count": inj["count"],
                })
            if end == len(text):
                break
            start = max(start + 1, end - overlap_chars)

    return chunks
