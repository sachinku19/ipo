from fastapi import APIRouter
from pydantic import BaseModel, Field
from app.ai.chunking.chunker import chunk_pages
from app.ai.citations.validator import validate_citations
from app.ai.ingestion.pdf_extractor import extract_pdf_pages
from app.ai.retrieval.retriever import retrieve_relevant_chunks
from app.ai.risk_analysis.classifier import classify_risks_from_chunks

router = APIRouter(prefix="/api/v1/ai", tags=["ai"])


class ExtractRequest(BaseModel):
    document_id: str = Field(..., min_length=1)
    content_base64: str = Field(..., min_length=1)


class RetrieveRequest(BaseModel):
    question: str = Field(..., min_length=1)
    chunks: list[dict] = Field(default_factory=list)
    top_k: int = Field(default=5, ge=1, le=12)


class ValidateCitationsRequest(BaseModel):
    citations: list[dict] = Field(default_factory=list)
    documents: list[dict] = Field(default_factory=list)
    chunks: list[dict] = Field(default_factory=list)


class RiskRequest(BaseModel):
    chunks: list[dict] = Field(default_factory=list)


@router.post("/extract")
def extract_and_chunk(payload: ExtractRequest):
    extracted = extract_pdf_pages(payload.content_base64)
    chunks = chunk_pages(payload.document_id, extracted["pages"]) if extracted["pages"] else []
    injection_flags = sum(int(c.get("injection_count", 0)) for c in chunks)
    return {
        "success": True,
        "data": {
            "status": extracted["status"],
            "page_count": extracted["page_count"],
            "pages": extracted["pages"],
            "chunks": chunks,
            "errors": extracted["errors"],
            "injection_flags": injection_flags,
        },
    }


@router.post("/retrieve")
def retrieve_endpoint(payload: RetrieveRequest):
    results = retrieve_relevant_chunks(payload.question, payload.chunks, payload.top_k)
    return {"success": True, "data": results}


@router.post("/validate-citations")
def validate_citations_endpoint(payload: ValidateCitationsRequest):
    docs_map = {str(d["id"]): d for d in payload.documents}
    chunks_map = {str(c["chunk_id"]): c for c in payload.chunks}
    validated = validate_citations(payload.citations, docs_map, chunks_map)
    return {"success": True, "data": validated}


@router.post("/classify-risks")
def classify_risks_endpoint(payload: RiskRequest):
    return {"success": True, "data": classify_risks_from_chunks(payload.chunks)}
