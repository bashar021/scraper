from __future__ import annotations

from typing import Any
import uuid
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
import httpx
from sqlalchemy.orm import Session

from core.security import is_safe_url
from core.structured import extract_structured_page_data
from db.models import ScraperDataRow
from db.session import get_db

router = APIRouter(prefix="/v1/structured", tags=["structured"])


class ScrapeUrlRequest(BaseModel):
    url: str = Field(min_length=1, max_length=2048)
    custom_selectors: dict[str, str] | None = None


@router.post("/preview")
def preview_page_data(body: ScrapeUrlRequest) -> dict[str, Any]:
    """Test and preview structured data extraction for any URL immediately."""
    if not is_safe_url(body.url):
        raise HTTPException(status_code=400, detail="URL is not allowed (private/reserved IP or invalid scheme).")

    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
        )
    }

    try:
        with httpx.Client(timeout=20.0, follow_redirects=True, headers=headers) as client:
            resp = client.get(body.url)
            if resp.status_code != 200:
                raise HTTPException(status_code=400, detail=f"Target URL returned HTTP {resp.status_code}")
            return extract_structured_page_data(resp.text, body.url, body.custom_selectors)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/items")
def list_structured_items(
    session_id: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    q = db.query(ScraperDataRow)
    if session_id:
        q = q.filter(ScraperDataRow.session_id == uuid.UUID(session_id))
    total = q.count()
    rows = q.order_by(ScraperDataRow.created_at.desc()).offset(offset).limit(limit).all()

    items = [
        {
            "id": str(r.id),
            "session_id": str(r.session_id),
            "url": r.url,
            "title": r.title,
            "markdown": r.markdown_content,
            "clean_text": r.clean_text,
            "metadata": r.metadata_json,
            "fields": r.fields_json,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]
    return {"items": items, "total": total}
