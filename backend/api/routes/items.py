from __future__ import annotations

import io
from pathlib import Path
from typing import Any
import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from config import Settings, get_settings
from core.exporter import create_images_zip_archive, export_images_to_csv, export_images_to_json
from db.models import DatasetHashMapRow, ScraperImageRow
from db.session import get_db

router = APIRouter(prefix="/v1/items", tags=["items"])


class BatchDeleteRequest(BaseModel):
    item_ids: list[str] = Field(min_length=1)


class BatchCategoryRequest(BaseModel):
    item_ids: list[str] = Field(min_length=1)
    category_id: str | None = None


class GroundTruthUpdate(BaseModel):
    ground_truth: str | None = None
    bbox: dict[str, Any] | None = None


def image_to_dict(row: ScraperImageRow) -> dict[str, Any]:
    ds_name = row.dataset.name if row.dataset else None
    ds_id_str = str(row.dataset_id) if row.dataset_id else None
    return {
        "id": str(row.id),
        "session_id": str(row.session_id),
        "dataset_id": ds_id_str,
        "dataset_name": ds_name,
        "category_id": ds_id_str,
        "category_name": ds_name,
        "source_url": row.source_url,
        "file_path": row.file_path,
        "content_hash": row.content_hash,
        "phash": row.phash,
        "alt_text": row.alt_text,
        "context": row.context_json,
        "file_size_bytes": row.file_size_bytes,
        "width": row.width,
        "height": row.height,
        "page_url": row.page_url,
        "ground_truth": row.ground_truth,
        "gt_bbox": row.gt_bbox,
        "provider": row.provider,
        "license": row.license,
        "license_url": row.license_url,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


@router.get("/images")
def list_images(
    category_id: str | None = Query(default=None),
    dataset_id: str | None = Query(default=None),
    session_id: str | None = Query(default=None),
    search: str | None = Query(default=None),
    has_ground_truth: bool | None = Query(default=None),
    provider: str | None = Query(default=None),
    has_license: bool | None = Query(default=None),
    min_width: int | None = Query(default=None),
    sort_by: str = Query(default="created_at_desc"),
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    q = db.query(ScraperImageRow).options(joinedload(ScraperImageRow.dataset))
    target_id = dataset_id or category_id
    if target_id:
        q = q.filter(ScraperImageRow.dataset_id == uuid.UUID(target_id))
    if session_id:
        q = q.filter(ScraperImageRow.session_id == uuid.UUID(session_id))
    if provider:
        q = q.filter(ScraperImageRow.provider == provider)
    if has_ground_truth is True:
        q = q.filter(ScraperImageRow.ground_truth.isnot(None), ScraperImageRow.ground_truth != "")
    elif has_ground_truth is False:
        q = q.filter(or_(ScraperImageRow.ground_truth.is_(None), ScraperImageRow.ground_truth == ""))
    if has_license is True:
        q = q.filter(ScraperImageRow.license.isnot(None), ScraperImageRow.license != "")
    if min_width:
        q = q.filter(ScraperImageRow.width >= min_width)
    if search:
        pattern = f"%{search}%"
        q = q.filter(or_(
            ScraperImageRow.alt_text.ilike(pattern),
            ScraperImageRow.source_url.ilike(pattern),
            ScraperImageRow.ground_truth.ilike(pattern),
        ))

    total = q.count()
    if sort_by == "created_at_asc":
        q = q.order_by(ScraperImageRow.created_at.asc())
    elif sort_by == "size_desc":
        q = q.order_by(ScraperImageRow.file_size_bytes.desc())
    else:
        q = q.order_by(ScraperImageRow.created_at.desc())

    rows = q.offset(offset).limit(limit).all()
    return {"images": [image_to_dict(r) for r in rows], "total": total}


@router.get("/images/{image_id}/file")
def get_image_file(image_id: str, db: Session = Depends(get_db)) -> FileResponse:
    row = db.query(ScraperImageRow).filter_by(id=uuid.UUID(image_id)).first()
    if not row:
        raise HTTPException(status_code=404, detail="Image not found")
    p = Path(row.file_path)
    if not p.exists():
        raise HTTPException(status_code=404, detail="Image file missing from disk")

    suffix = p.suffix.lower()
    media_types = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".gif": "image/gif",
        ".webp": "image/webp",
    }
    return FileResponse(p, media_type=media_types.get(suffix, "application/octet-stream"), filename=p.name)


@router.put("/images/{image_id}/ground-truth")
def update_image_ground_truth(
    image_id: str,
    body: GroundTruthUpdate,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.query(ScraperImageRow).filter_by(id=uuid.UUID(image_id)).first()
    if not row:
        raise HTTPException(status_code=404, detail="Image not found")
    row.ground_truth = body.ground_truth.strip() if body.ground_truth else None
    if row.ground_truth is None:
        row.gt_bbox = None
    elif body.bbox is not None:
        row.gt_bbox = body.bbox
    db.commit()
    db.refresh(row)
    return image_to_dict(row)


@router.delete("/images/{image_id}")
def delete_image(image_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    row = db.query(ScraperImageRow).filter_by(id=uuid.UUID(image_id)).first()
    if not row:
        raise HTTPException(status_code=404, detail="Image not found")

    # Mark hash map that image is removed from disk, but KEEP HASH MAP ROW PERMANENTLY!
    if row.dataset_id:
        db.query(DatasetHashMapRow).filter_by(
            dataset_id=row.dataset_id,
            content_hash=row.content_hash,
        ).update({"is_currently_stored": False})

    p = Path(row.file_path)
    if p.exists():
        p.unlink(missing_ok=True)
    db.delete(row)
    db.commit()
    return {"deleted": True, "map_key_retained": True}


@router.post("/images/batch-delete")
def batch_delete_images(body: BatchDeleteRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    uuids = [uuid.UUID(i) for i in body.item_ids]
    rows = db.query(ScraperImageRow).filter(ScraperImageRow.id.in_(uuids)).all()
    count = 0
    for r in rows:
        if r.dataset_id:
            db.query(DatasetHashMapRow).filter_by(
                dataset_id=r.dataset_id,
                content_hash=r.content_hash,
            ).update({"is_currently_stored": False})

        p = Path(r.file_path)
        if p.exists():
            p.unlink(missing_ok=True)
        db.delete(r)
        count += 1
    db.commit()
    return {"deleted_count": count, "map_keys_retained": True}


@router.post("/images/batch-category")
def batch_update_category(body: BatchCategoryRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    uuids = [uuid.UUID(i) for i in body.item_ids]
    cat_uuid = uuid.UUID(body.category_id) if body.category_id else None
    count = db.query(ScraperImageRow).filter(ScraperImageRow.id.in_(uuids)).update(
        {"category_id": cat_uuid}, synchronize_session=False
    )
    db.commit()
    return {"updated_count": count}


@router.post("/images/export-zip")
def export_images_zip(body: BatchDeleteRequest, db: Session = Depends(get_db)) -> Response:
    uuids = [uuid.UUID(i) for i in body.item_ids]
    images = db.query(ScraperImageRow).filter(ScraperImageRow.id.in_(uuids)).all()
    if not images:
        raise HTTPException(status_code=404, detail="No matching images found to export")
    zip_buf = create_images_zip_archive(images)
    return Response(
        content=zip_buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": "attachment; filename=scraped_dataset.zip"},
    )
