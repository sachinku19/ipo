from __future__ import annotations


def validate_citations(citations: list[dict], documents_by_id: dict[str, dict], chunks_by_id: dict[str, dict]) -> list[dict]:
    """
    Validates every citation against existing documents, page bounds, and chunks.
    Invalid citations are marked `is_valid=False` and never promoted as verified evidence.
    """
    validated: list[dict] = []
    for c in citations:
        doc = documents_by_id.get(str(c.get("document_id")))
        chunk = chunks_by_id.get(str(c.get("chunk_id")))
        page_num = c.get("page_number")

        ok = (
            doc is not None
            and chunk is not None
            and isinstance(page_num, int)
            and 1 <= page_num <= int(doc.get("page_count", 0))
            and int(chunk.get("page_number", -1)) == page_num
        )
        validated.append({**c, "is_valid": ok})
    return validated
