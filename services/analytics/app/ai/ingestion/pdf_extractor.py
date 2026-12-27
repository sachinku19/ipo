from __future__ import annotations
import base64
import io
import re
from pypdf import PdfReader

SECTION_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("Risk Factors", re.compile(r"\brisk\s+factors?\b", re.IGNORECASE)),
    ("Objects of the Issue", re.compile(r"\bobjects?\s+of\s+the\s+(issue|offer)\b", re.IGNORECASE)),
    ("Financial Information", re.compile(r"\bfinancial\s+(information|statements?|summary|highlights)\b", re.IGNORECASE)),
    ("Our Business", re.compile(r"\b(our\s+business|business\s+model|company\s+overview)\b", re.IGNORECASE)),
    ("Industry Overview", re.compile(r"\bindustry\s+overview\b", re.IGNORECASE)),
    ("Capital Structure & Shareholding", re.compile(r"\b(capital\s+structure|shareholding\s+pattern|promoter\s+holding)\b", re.IGNORECASE)),
    ("Promoters", re.compile(r"\bour\s+promoters?\b", re.IGNORECASE)),
    ("Litigation & Legal Proceedings", re.compile(r"\b(litigation|legal\s+proceedings?|outstanding\s+dues)\b", re.IGNORECASE)),
    ("Related Party Transactions", re.compile(r"\brelated[\s-]+party\b", re.IGNORECASE)),
    ("MD&A", re.compile(r"\bmanagement.?s?\s+discussion\b", re.IGNORECASE)),
]


def detect_section(text: str, default: str = "General") -> str:
    sample = text[:500]
    for label, pattern in SECTION_PATTERNS:
        if pattern.search(sample):
            return label
    return default


def normalize_text(raw: str) -> str:
    cleaned = re.sub(r"\r\n?", "\n", raw)
    cleaned = re.sub(r"[ \t]+", " ", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def extract_pdf_pages(content_base64: str) -> dict:
    """Extracts page-level text from a base64-encoded PDF safely."""
    try:
        raw_bytes = base64.b64decode(content_base64, validate=True)
    except Exception:
        return {
            "status": "FAILED",
            "page_count": 0,
            "pages": [],
            "errors": ["Invalid base64 payload."],
        }

    if not raw_bytes.startswith(b"%PDF-"):
        return {
            "status": "FAILED",
            "page_count": 0,
            "pages": [],
            "errors": ["File does not start with a valid %PDF- header."],
        }

    try:
        reader = PdfReader(io.BytesIO(raw_bytes))
    except Exception as exc:
        return {
            "status": "FAILED",
            "page_count": 0,
            "pages": [],
            "errors": [f"Corrupted or unreadable PDF: {exc}"],
        }

    total_pages = len(reader.pages)
    if total_pages == 0:
        return {
            "status": "FAILED",
            "page_count": 0,
            "pages": [],
            "errors": ["PDF contains zero pages."],
        }

    pages: list[dict] = []
    errors: list[str] = []
    last_section = "General"
    empty_pages = 0

    for idx, page in enumerate(reader.pages, start=1):
        try:
            extracted = normalize_text(page.extract_text() or "")
        except Exception as exc:
            extracted = ""
            errors.append(f"Page {idx} extraction error: {exc}")

        if not extracted:
            empty_pages += 1
        else:
            last_section = detect_section(extracted, last_section)

        pages.append({
            "page_number": idx,
            "section": last_section,
            "text": extracted,
        })

    if empty_pages == total_pages:
        status = "NEEDS_REVIEW"
        errors.append("No selectable text extracted (PDF may be scanned images; OCR required).")
    elif empty_pages > 0 or errors:
        status = "PARTIALLY_PROCESSED"
    else:
        status = "INDEXED"

    return {
        "status": status,
        "page_count": total_pages,
        "pages": pages,
        "errors": errors,
    }
