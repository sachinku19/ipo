from __future__ import annotations
import math
import re

STOPWORDS = {
    "the", "is", "are", "of", "to", "in", "for", "and", "or", "a", "an", "on", "this",
    "that", "with", "what", "how", "why", "its", "by", "from", "at", "be", "as", "about",
    "explain", "tell", "me", "does", "can", "it",
}


def _tokenize(text: str) -> list[str]:
    tokens = re.findall(r"[a-z0-9]+", text.lower())
    return [t for t in tokens if len(t) > 1 and t not in STOPWORDS]


def retrieve_relevant_chunks(question: str, chunks: list[dict], top_k: int = 5) -> list[dict]:
    """
    Lightweight BM25-inspired lexical retriever for local/zero-vector-DB environments.
    Always returns actual chunks with exact page numbers; returns [] if no term overlap.
    """
    q_tokens = _tokenize(question)
    if not q_tokens or not chunks:
        return []

    n_docs = len(chunks)
    tokenized_docs = [_tokenize(c.get("text", "") + " " + c.get("section", "")) for c in chunks]
    avgdl = sum(len(d) for d in tokenized_docs) / max(n_docs, 1)

    df: dict[str, int] = {}
    for term in set(q_tokens):
        df[term] = sum(1 for d in tokenized_docs if term in d)

    scored: list[tuple[float, dict]] = []
    k1, b = 1.5, 0.75

    for chunk, d_tokens in zip(chunks, tokenized_docs):
        if not d_tokens:
            continue
        score = 0.0
        dl = len(d_tokens)
        tf_map: dict[str, int] = {}
        for tok in d_tokens:
            tf_map[tok] = tf_map.get(tok, 0) + 1

        for term in set(q_tokens):
            freq = tf_map.get(term, 0)
            if freq == 0:
                continue
            doc_freq = df.get(term, 0)
            idf = math.log(1.0 + (n_docs - doc_freq + 0.5) / (doc_freq + 0.5))
            denom = freq + k1 * (1.0 - b + b * (dl / max(avgdl, 1.0)))
            score += idf * ((freq * (k1 + 1.0)) / denom)

        if score > 0:
            scored.append((round(score, 4), {**chunk, "score": round(score, 4)}))

    scored.sort(key=lambda item: item[0], reverse=True)
    return [item[1] for item in scored[:top_k]]
