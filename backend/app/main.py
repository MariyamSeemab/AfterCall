"""
AFTERCALL – FastAPI application entry point.
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.security import validate_security_config
from app.api.v1 import router as api_v1_router

# Fail at startup, not on the first request, if the signing secret is weak outside development.
validate_security_config()

app = FastAPI(
    title="AFTERCALL API",
    description="Missed Call Recovery & Customer Follow-up Platform",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_PUBLIC_URL],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_v1_router, prefix="/api/v1")


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "aftercall-api"}
