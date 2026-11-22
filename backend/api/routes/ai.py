from __future__ import annotations

import os
from pathlib import Path
from typing import Any
import uuid
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from config import Settings, get_settings
from core.ai_gemini import (
    AVAILABLE_GEMINI_MODELS,
    DEFAULT_GEMINI_PROMPTS,
    call_gemini_extract,
    start_label_job,
    stop_label_job,
)
from db.models import ScraperImageRow, ScraperLabelJobRow
from db.session import get_db

router = APIRouter(prefix="/v1/ai", tags=["ai"])


class GeminiExtractRequest(BaseModel):
    image_id: str
    prompt: str = Field(min_length=1, max_length=10000)
    model: str | None = None
    api_key: str | None = None


class LabelJobStartRequest(BaseModel):
    category_id: str | None = None
    session_id: str | None = None
    prompt: str | None = None
    model: str | None = None
    api_key: str | None = None
    limit: int | None = Field(default=None, ge=1)


def label_job_to_dict(row: ScraperLabelJobRow) -> dict[str, Any]:
    return {
        "id": str(row.id),
        "category_id": str(row.category_id) if row.category_id else None,
        "session_id": str(row.session_id) if row.session_id else None,
        "status": row.status,
        "total": row.total,
        "processed": row.processed,
        "saved": row.saved,
        "failed": row.failed,
        "error": row.error,
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "completed_at": row.completed_at.isoformat() if row.completed_at else None,
    }


@router.get("/config")
def get_ai_config(settings: Settings = Depends(get_settings)) -> dict[str, Any]:
    has_key = bool(
        settings.gemini_api_key
        or os.environ.get("GEMINI_API_KEY")
        or os.environ.get("GOOGLE_API_KEY")
    )
    return {
        "has_api_key": has_key,
        "default_model": settings.gemini_model,
        "available_models": AVAILABLE_GEMINI_MODELS,
        "prompts": DEFAULT_GEMINI_PROMPTS,
    }


@router.post("/extract")
def extract_single_image(
    body: GeminiExtractRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    row = db.query(ScraperImageRow).filter_by(id=uuid.UUID(body.image_id)).first()
    if not row:
        raise HTTPException(status_code=404, detail="Image not found")
    p = Path(row.file_path)
    if not p.exists():
        raise HTTPException(status_code=404, detail="Image file missing from disk")

    try:
        return call_gemini_extract(
            settings=settings,
            image_bytes=p.read_bytes(),
            mime_type="image/jpeg",
            prompt=body.prompt,
            api_key=body.api_key,
            model=body.model,
            image_width=row.width,
            image_height=row.height,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/label-jobs")
def create_label_job(
    body: LabelJobStartRequest,
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    try:
        job = start_label_job(
            settings=settings,
            category_id=body.category_id,
            session_id=body.session_id,
            prompt=body.prompt,
            model=body.model,
            api_key=body.api_key,
            limit=body.limit,
        )
        return {"job": job}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/label-jobs")
def list_label_jobs(db: Session = Depends(get_db)) -> dict[str, Any]:
    rows = db.query(ScraperLabelJobRow).order_by(ScraperLabelJobRow.created_at.desc()).limit(20).all()
    return {"jobs": [label_job_to_dict(r) for r in rows]}


@router.get("/label-jobs/{job_id}")
def get_label_job(job_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    row = db.query(ScraperLabelJobRow).filter_by(id=uuid.UUID(job_id)).first()
    if not row:
        raise HTTPException(status_code=404, detail="Label job not found")
    return {"job": label_job_to_dict(row)}


@router.post("/label-jobs/{job_id}/stop")
def stop_job(job_id: str) -> dict[str, Any]:
    ok = stop_label_job(job_id)
    return {"stopped": ok}
