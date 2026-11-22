from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import Any
import uuid
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.interval import IntervalTrigger

from config import get_settings
from core.engine import start_scrape_session
from db.models import ScraperScheduleRow
from db.session import session_scope

logger = logging.getLogger("omniscrape.scheduler")

_scheduler: BackgroundScheduler | None = None


def init_scheduler() -> BackgroundScheduler:
    """Initialize and start the background scheduler."""
    global _scheduler
    if _scheduler is None:
        settings = get_settings()
        _scheduler = BackgroundScheduler(timezone=settings.scheduler_timezone)
        _scheduler.start()
        reload_all_schedules()
    return _scheduler


def get_scheduler() -> BackgroundScheduler | None:
    return _scheduler


def shutdown_scheduler() -> None:
    global _scheduler
    if _scheduler and _scheduler.running:
        _scheduler.shutdown(wait=False)
        _scheduler = None


def reload_all_schedules() -> None:
    """Read all active schedules from SQLite and register them with APScheduler."""
    if not _scheduler:
        return

    # Clear existing jobs
    _scheduler.remove_all_jobs()

    with session_scope() as db:
        schedules = db.query(ScraperScheduleRow).filter_by(is_enabled=True).all()
        for sched in schedules:
            try:
                _register_job(_scheduler, sched)
            except Exception as e:
                logger.error("Failed to register schedule %s: %s", sched.name, e)


def _execute_scheduled_scrape(schedule_id: str) -> None:
    """Callback fired by APScheduler when schedule triggers."""
    settings = get_settings()
    sched_uuid = uuid.UUID(schedule_id)
    with session_scope() as db:
        row = db.query(ScraperScheduleRow).filter_by(id=sched_uuid).first()
        if not row or not row.is_enabled:
            return
        config = dict(row.config_json)
        cat_id = str(row.category_id) if row.category_id else None
        row.last_run_at = datetime.now(UTC)
        row.total_runs += 1

    try:
        res = start_scrape_session(
            settings=settings,
            seed_url=config.get("seed_url"),
            keywords=config.get("keywords", ""),
            scrape_type=config.get("scrape_type", "media"),
            category_id=cat_id,
            max_images=int(config.get("max_images") or 100),
            max_pages=int(config.get("max_pages") or 20),
            depth=int(config.get("depth") or 1),
            sources=config.get("sources"),
            max_per_source=config.get("max_per_source"),
        )
        with session_scope() as db:
            row = db.query(ScraperScheduleRow).filter_by(id=sched_uuid).first()
            if row:
                row.last_status = "triggered"
    except Exception as exc:
        logger.error("Scheduled scrape %s failed to launch: %s", schedule_id, exc)
        with session_scope() as db:
            row = db.query(ScraperScheduleRow).filter_by(id=sched_uuid).first()
            if row:
                row.last_status = f"failed: {exc}"


def _register_job(scheduler: BackgroundScheduler, row: ScraperScheduleRow) -> None:
    """Attach one schedule row as an APScheduler job."""
    job_id = f"sched_{row.id}"
    if scheduler.get_job(job_id):
        scheduler.remove_job(job_id)

    if not row.is_enabled:
        return

    job = None
    if row.trigger_type == "cron" and row.cron_expression:
        trigger = CronTrigger.from_crontab(row.cron_expression)
        job = scheduler.add_job(
            _execute_scheduled_scrape,
            trigger=trigger,
            args=[str(row.id)],
            id=job_id,
            replace_existing=True,
        )
    elif row.trigger_type == "interval" and row.interval_seconds:
        trigger = IntervalTrigger(seconds=row.interval_seconds)
        job = scheduler.add_job(
            _execute_scheduled_scrape,
            trigger=trigger,
            args=[str(row.id)],
            id=job_id,
            replace_existing=True,
        )

    if job:
        next_run = job.next_run_time
        with session_scope() as db:
            r = db.query(ScraperScheduleRow).filter_by(id=row.id).first()
            if r:
                r.next_run_at = next_run


def update_schedule_job(schedule_id: str) -> None:
    """Called after inserting or updating a schedule."""
    if not _scheduler:
        return
    with session_scope() as db:
        row = db.query(ScraperScheduleRow).filter_by(id=uuid.UUID(schedule_id)).first()
        if row:
            _register_job(_scheduler, row)
        else:
            job_id = f"sched_{schedule_id}"
            if _scheduler.get_job(job_id):
                _scheduler.remove_job(job_id)
