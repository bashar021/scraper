from __future__ import annotations

import shutil
from typing import Any
from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from config import Settings, get_settings
from core.scheduler import get_scheduler
from db.models import DatasetRow, ScraperCategoryRow, ScraperDataRow, ScraperImageRow, ScraperScheduleRow, ScraperSessionRow
from db.session import get_db

router = APIRouter(prefix="/v1/stats", tags=["stats"])


@router.get("")
def get_dashboard_stats(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    total_images = db.query(func.count(ScraperImageRow.id)).scalar() or 0
    total_sessions = db.query(func.count(ScraperSessionRow.id)).scalar() or 0
    active_sessions = (
        db.query(func.count(ScraperSessionRow.id))
        .filter(ScraperSessionRow.status.in_(["pending", "running"]))
        .scalar()
        or 0
    )
    total_structured_data = db.query(func.count(ScraperDataRow.id)).scalar() or 0
    images_with_gt = (
        db.query(func.count(ScraperImageRow.id))
        .filter(ScraperImageRow.ground_truth.isnot(None), ScraperImageRow.ground_truth != "")
        .scalar()
        or 0
    )
    total_size_bytes = db.query(func.coalesce(func.sum(ScraperImageRow.file_size_bytes), 0)).scalar() or 0
    active_schedules = db.query(func.count(ScraperScheduleRow.id)).filter_by(is_enabled=True).scalar() or 0

    # Disk usage
    disk_total, disk_used, disk_free = shutil.disk_usage(str(settings.base_dir))

    # Per-dataset summary
    cat_summary = (
        db.query(
            DatasetRow.id,
            DatasetRow.name,
            func.count(ScraperImageRow.id).label("count"),
        )
        .outerjoin(ScraperImageRow, ScraperImageRow.dataset_id == DatasetRow.id)
        .group_by(DatasetRow.id)
        .all()
    )

    sched = get_scheduler()
    scheduler_running = bool(sched and sched.running)

    return {
        "total_images": total_images,
        "total_structured_data": total_structured_data,
        "total_sessions": total_sessions,
        "active_sessions": active_sessions,
        "images_with_gt": images_with_gt,
        "images_without_gt": max(0, total_images - images_with_gt),
        "total_size_bytes": total_size_bytes,
        "active_schedules": active_schedules,
        "scheduler_running": scheduler_running,
        "disk": {
            "total_bytes": disk_total,
            "used_bytes": disk_used,
            "free_bytes": disk_free,
        },
        "categories": [{"id": str(c.id), "name": c.name, "image_count": c.count} for c in cat_summary],
    }
