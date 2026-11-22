from __future__ import annotations

import uuid
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from db.models import DatasetHashMapRow, DatasetRow, ScraperImageRow
from db.session import get_db

router = APIRouter(prefix="/v1/datasets", tags=["datasets"])


class DatasetCreate(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    description: str | None = None
    ocr_type: str = "general"


class DatasetUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    ocr_type: str | None = None


@router.get("")
def list_datasets(db: Session = Depends(get_db)) -> dict[str, Any]:
    datasets = db.query(DatasetRow).order_by(DatasetRow.name.asc()).all()

    results = []
    for d in datasets:
        # Active stored images
        img_count = db.query(func.count(ScraperImageRow.id)).filter_by(dataset_id=d.id).scalar() or 0
        # Permanent memorized deduplication map keys (never deleted)
        map_keys_count = db.query(func.count(DatasetHashMapRow.id)).filter_by(dataset_id=d.id).scalar() or 0
        prevented_redownloads = max(0, map_keys_count - img_count)

        results.append({
            "id": str(d.id),
            "name": d.name,
            "description": d.description,
            "ocr_type": d.ocr_type,
            "created_at": d.created_at.isoformat() if d.created_at else None,
            "image_count": img_count,
            "memorized_map_keys": map_keys_count,
            "prevented_redownloads": prevented_redownloads,
        })

    return {"datasets": results, "categories": results}  # Returns both keys for seamless compatibility


@router.post("", status_code=201)
def create_dataset(body: DatasetCreate, db: Session = Depends(get_db)) -> dict[str, Any]:
    existing = db.query(DatasetRow).filter_by(name=body.name.strip()).first()
    if existing:
        raise HTTPException(status_code=400, detail="Dataset name already exists")
    row = DatasetRow(
        name=body.name.strip(),
        description=body.description,
        ocr_type=body.ocr_type,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "id": str(row.id),
        "name": row.name,
        "description": row.description,
        "ocr_type": row.ocr_type,
        "created_at": row.created_at.isoformat(),
        "image_count": 0,
        "memorized_map_keys": 0,
        "prevented_redownloads": 0,
    }


@router.get("/{dataset_id}")
def get_dataset(dataset_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    d_uuid = uuid.UUID(dataset_id)
    row = db.query(DatasetRow).filter_by(id=d_uuid).first()
    if not row:
        raise HTTPException(status_code=404, detail="Dataset not found")
    img_count = db.query(func.count(ScraperImageRow.id)).filter_by(dataset_id=row.id).scalar() or 0
    map_keys_count = db.query(func.count(DatasetHashMapRow.id)).filter_by(dataset_id=row.id).scalar() or 0
    return {
        "dataset": {
            "id": str(row.id),
            "name": row.name,
            "description": row.description,
            "ocr_type": row.ocr_type,
            "created_at": row.created_at.isoformat() if row.created_at else None,
            "image_count": img_count,
            "memorized_map_keys": map_keys_count,
            "prevented_redownloads": max(0, map_keys_count - img_count),
        }
    }


@router.put("/{dataset_id}")
def update_dataset(dataset_id: str, body: DatasetUpdate, db: Session = Depends(get_db)) -> dict[str, Any]:
    d_uuid = uuid.UUID(dataset_id)
    row = db.query(DatasetRow).filter_by(id=d_uuid).first()
    if not row:
        raise HTTPException(status_code=404, detail="Dataset not found")
    if body.name is not None:
        row.name = body.name.strip()
    if body.description is not None:
        row.description = body.description
    if body.ocr_type is not None:
        row.ocr_type = body.ocr_type
    db.commit()
    db.refresh(row)
    return {
        "id": str(row.id),
        "name": row.name,
        "description": row.description,
        "ocr_type": row.ocr_type,
    }


@router.delete("/{dataset_id}")
def delete_dataset(dataset_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    d_uuid = uuid.UUID(dataset_id)
    row = db.query(DatasetRow).filter_by(id=d_uuid).first()
    if not row:
        raise HTTPException(status_code=404, detail="Dataset not found")
    db.delete(row)
    db.commit()
    return {"deleted": True}


@router.get("/{dataset_id}/map")
def get_dataset_map_keys(
    dataset_id: str,
    limit: int = Query(default=100, ge=1, le=1000),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Inspect the permanent deduplication map memory for this dataset."""
    d_uuid = uuid.UUID(dataset_id)
    total_keys = db.query(func.count(DatasetHashMapRow.id)).filter_by(dataset_id=d_uuid).scalar() or 0
    rows = (
        db.query(DatasetHashMapRow)
        .filter_by(dataset_id=d_uuid)
        .order_by(DatasetHashMapRow.first_seen_at.desc())
        .limit(limit)
        .all()
    )
    keys = [
        {
            "id": str(r.id),
            "content_hash": r.content_hash,
            "phash": r.phash,
            "source_url": r.source_url,
            "is_currently_stored": r.is_currently_stored,
            "first_seen_at": r.first_seen_at.isoformat() if r.first_seen_at else None,
        }
        for r in rows
    ]
    return {
        "dataset_id": dataset_id,
        "total_keys": total_keys,
        "total_memorized_keys": total_keys,
        "keys": keys,
    }
