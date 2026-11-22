from __future__ import annotations

import uuid
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from core.scheduler import update_schedule_job
from db.models import ScraperScheduleRow
from db.session import get_db

router = APIRouter(prefix="/v1/schedules", tags=["schedules"])


class ScheduleCreate(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    description: str | None = None
    category_id: str | None = None
    trigger_type: str = "interval"  # 'interval' or 'cron'
    interval_seconds: int | None = Field(default=3600, ge=60)
    cron_expression: str | None = None
    is_enabled: bool = True
    config: dict[str, Any] = Field(default_factory=dict)


class ScheduleUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    category_id: str | None = None
    trigger_type: str | None = None
    interval_seconds: int | None = None
    cron_expression: str | None = None
    is_enabled: bool | None = None
    config: dict[str, Any] | None = None


def schedule_to_dict(row: ScraperScheduleRow) -> dict[str, Any]:
    return {
        "id": str(row.id),
        "name": row.name,
        "description": row.description,
        "category_id": str(row.category_id) if row.category_id else None,
        "trigger_type": row.trigger_type,
        "interval_seconds": row.interval_seconds,
        "cron_expression": row.cron_expression,
        "is_enabled": row.is_enabled,
        "config": row.config_json,
        "total_runs": row.total_runs,
        "last_run_at": row.last_run_at.isoformat() if row.last_run_at else None,
        "next_run_at": row.next_run_at.isoformat() if row.next_run_at else None,
        "last_status": row.last_status,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


@router.get("")
def list_schedules(db: Session = Depends(get_db)) -> dict[str, Any]:
    rows = db.query(ScraperScheduleRow).order_by(ScraperScheduleRow.created_at.desc()).all()
    return {"schedules": [schedule_to_dict(r) for r in rows]}


@router.post("", status_code=201)
def create_schedule(body: ScheduleCreate, db: Session = Depends(get_db)) -> dict[str, Any]:
    cat_uuid = uuid.UUID(body.category_id) if body.category_id else None
    row = ScraperScheduleRow(
        name=body.name.strip(),
        description=body.description,
        category_id=cat_uuid,
        trigger_type=body.trigger_type,
        interval_seconds=body.interval_seconds,
        cron_expression=body.cron_expression,
        is_enabled=body.is_enabled,
        config_json=body.config,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    update_schedule_job(str(row.id))
    return schedule_to_dict(row)


@router.put("/{schedule_id}")
def update_schedule(schedule_id: str, body: ScheduleUpdate, db: Session = Depends(get_db)) -> dict[str, Any]:
    sched_uuid = uuid.UUID(schedule_id)
    row = db.query(ScraperScheduleRow).filter_by(id=sched_uuid).first()
    if not row:
        raise HTTPException(status_code=404, detail="Schedule not found")

    if body.name is not None:
        row.name = body.name.strip()
    if body.description is not None:
        row.description = body.description
    if body.category_id is not None:
        row.category_id = uuid.UUID(body.category_id) if body.category_id else None
    if body.trigger_type is not None:
        row.trigger_type = body.trigger_type
    if body.interval_seconds is not None:
        row.interval_seconds = body.interval_seconds
    if body.cron_expression is not None:
        row.cron_expression = body.cron_expression
    if body.is_enabled is not None:
        row.is_enabled = body.is_enabled
    if body.config is not None:
        row.config_json = body.config

    db.commit()
    db.refresh(row)
    update_schedule_job(str(row.id))
    return schedule_to_dict(row)


@router.delete("/{schedule_id}")
def delete_schedule(schedule_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    sched_uuid = uuid.UUID(schedule_id)
    row = db.query(ScraperScheduleRow).filter_by(id=sched_uuid).first()
    if not row:
        raise HTTPException(status_code=404, detail="Schedule not found")
    db.delete(row)
    db.commit()
    update_schedule_job(schedule_id)
    return {"deleted": True}


@router.post("/{schedule_id}/trigger")
def trigger_schedule_now(schedule_id: str) -> dict[str, Any]:
    """Manually invoke a scheduled job immediately."""
    from core.scheduler import _execute_scheduled_scrape
    _execute_scheduled_scrape(schedule_id)
    return {"triggered": True}
