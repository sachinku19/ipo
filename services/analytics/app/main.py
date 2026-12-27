from datetime import datetime, timezone
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.routers.ai import router as ai_router
from app.routers.analysis import router as analysis_router
from app.routers.health import router as health_router
from app.routers.intelligence import router as intelligence_router
from app.routers.metrics import router as metrics_router
from app.routers.stage10 import router as stage10_router

app = FastAPI(
    title="IPOVISTA Analytics Service",
    version="0.10.0",
    description="Deterministic financial, GMP, subscription, scenario, anomaly, scoring, backtesting, and grounded AI/RAG services for IPOVISTA.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={
            "success": False,
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "Invalid analytics request payload.",
                "details": exc.errors(),
            },
            "meta": {"timestamp": datetime.now(timezone.utc).isoformat()},
        },
    )


@app.exception_handler(Exception)
async def generic_exception_handler(_request: Request, _exc: Exception):
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "error": {
                "code": "INTERNAL_ERROR",
                "message": "An unexpected error occurred in the analytics service.",
            },
            "meta": {"timestamp": datetime.now(timezone.utc).isoformat()},
        },
    )


app.include_router(health_router)
app.include_router(metrics_router)
app.include_router(analysis_router)
app.include_router(intelligence_router)
app.include_router(ai_router)
app.include_router(stage10_router)
