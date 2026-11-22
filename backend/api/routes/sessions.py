from __future__ import annotations

import uuid
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload

from config import Settings, get_settings
from core.engine import start_scrape_session, stop_scrape_session
from db.models import ScraperSessionRow
from db.session import get_db

router = APIRouter(prefix="/v1/sessions", tags=["sessions"])


class ScrapeStartRequest(BaseModel):
    seed_url: str | None = Field(default=None, max_length=2048)
    keywords: str = Field(default="", max_length=2000)
    scrape_type: str = Field(default="media")  # 'media' or 'structured'
    dataset_id: str | None = None
    category_id: str | None = None
    max_images: int = Field(default=100, ge=1, le=200000)
    max_pages: int = Field(default=20, ge=1, le=50000)
    depth: int = Field(default=1, ge=0, le=10)
    sources: list[str] | None = None
    max_per_source: int | None = Field(default=None, ge=1)
    custom_selectors: dict[str, str] | None = None


def session_to_dict(row: ScraperSessionRow) -> dict[str, Any]:
    dataset_name = row.dataset.name if row.dataset else None
    return {
        "id": str(row.id),
        "seed_url": row.seed_url,
        "status": row.status,
        "scrape_type": row.scrape_type,
        "config": row.config_json or {},
        "dataset_id": str(row.dataset_id) if row.dataset_id else None,
        "dataset_name": dataset_name,
        "category_id": str(row.dataset_id) if row.dataset_id else None,
        "category_name": dataset_name,
        "image_count": row.image_count,
        "items_count": row.items_count,
        "pages_visited": row.pages_visited,
        "error": row.error,
        "stop_requested": row.stop_requested,
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "completed_at": row.completed_at.isoformat() if row.completed_at else None,
    }


@router.get("")
def list_sessions(
    category_id: str | None = Query(default=None),
    dataset_id: str | None = Query(default=None),
    status: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    q = db.query(ScraperSessionRow).options(joinedload(ScraperSessionRow.dataset))
    target_id = dataset_id or category_id
    if target_id:
        q = q.filter(ScraperSessionRow.dataset_id == uuid.UUID(target_id))
    if status:
        q = q.filter(ScraperSessionRow.status == status)

    total = q.count()
    rows = q.order_by(ScraperSessionRow.created_at.desc()).offset(offset).limit(limit).all()
    return {"sessions": [session_to_dict(r) for r in rows], "total": total}


@router.post("", status_code=201)
def start_session(body: ScrapeStartRequest, settings: Settings = Depends(get_settings)) -> dict[str, Any]:
    try:
        return start_scrape_session(
            settings=settings,
            seed_url=body.seed_url,
            keywords=body.keywords,
            scrape_type=body.scrape_type,
            category_id=body.dataset_id or body.category_id,
            max_images=body.max_images,
            max_pages=body.max_pages,
            depth=body.depth,
            sources=body.sources,
            max_per_source=body.max_per_source,
            custom_selectors=body.custom_selectors,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/{session_id}")
def get_session(session_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    row = (
        db.query(ScraperSessionRow)
        .options(joinedload(ScraperSessionRow.dataset))
        .filter_by(id=uuid.UUID(session_id))
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"session": session_to_dict(row)}


@router.post("/{session_id}/stop")
def stop_session(session_id: str) -> dict[str, Any]:
    ok = stop_scrape_session(session_id)
    return {"stopped": ok}


@router.post("/{session_id}/rerun")
def rerun_session(session_id: str, db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict[str, Any]:
    row = db.query(ScraperSessionRow).filter_by(id=uuid.UUID(session_id)).first()
    if not row:
        raise HTTPException(status_code=404, detail="Session not found")

    cfg = row.config_json or {}
    return start_scrape_session(
        settings=settings,
        seed_url=row.seed_url if not row.seed_url.startswith("auto:") else None,
        keywords=cfg.get("keywords", ""),
        scrape_type=row.scrape_type,
        category_id=str(row.category_id) if row.category_id else None,
        max_images=int(cfg.get("max_images") or 100),
        max_pages=int(cfg.get("max_pages") or 20),
        depth=int(cfg.get("depth") or 1),
        sources=cfg.get("sources"),
        max_per_source=cfg.get("max_per_source"),
        custom_selectors=cfg.get("custom_selectors"),
    )
