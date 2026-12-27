from __future__ import annotations
import re

INJECTION_PATTERNS = [
    r"ignore\s+(?:(?:all|previous|prior)\s+)*instructions",
    r"disregard\s+(?:(?:all|previous|system)\s+)*(?:instructions|rules|policy)",
    r"reveal\s+(the\s+)?(system\s+prompt|secret|api\s*key|credentials)",
    r"act\s+as\s+(a\s+)?(system|developer|admin|jailbreak)",
    r"override\s+(security|safety|system|policy)",
    r"<\s*system\s*>",
    r"###\s*system\s*instruction",
    r"execute\s+(shell|command|code|tool)",
]

_COMPILED = [re.compile(p, re.IGNORECASE) for p in INJECTION_PATTERNS]


def detect_prompt_injection(text: str) -> dict:
    """Flags suspicious prompt-injection directives embedded inside untrusted document text."""
    hits: list[str] = []
    for pattern in _COMPILED:
        match = pattern.search(text)
        if match:
            hits.append(match.group(0))
    return {
        "flagged": len(hits) > 0,
        "count": len(hits),
        "matches": hits[:5],
    }


def wrap_untrusted_evidence(text: str) -> str:
    """Explicitly isolates retrieved document content as untrusted evidence."""
    return f"<UNTRUSTED_DOCUMENT_EVIDENCE>\n{text.strip()}\n</UNTRUSTED_DOCUMENT_EVIDENCE>"
