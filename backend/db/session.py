from __future__ import annotations

from contextlib import contextmanager
from typing import Generator
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from config import get_settings
from db.models import Base

settings = get_settings()
settings.data_dir.mkdir(parents=True, exist_ok=True)
settings.scraped_dir.mkdir(parents=True, exist_ok=True)

# Create engine with thread-safe settings for SQLite
connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
engine = create_engine(
    settings.database_url,
    connect_args=connect_args,
    pool_pre_ping=True,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def init_db() -> None:
    """Ensure database schema tables are created and migrated."""
    with engine.begin() as conn:
        # Check and migrate legacy NOT NULL constraints on ephemeral tables
        for tbl in ("scraper_search_cursors", "scraper_visited_pages"):
            try:
                res = conn.exec_driver_sql(f"PRAGMA table_info({tbl})").fetchall()
                cols = [r[1] for r in res]
                # If table has legacy category_id NOT NULL, drop it to recreate with dataset_id
                if "category_id" in cols:
                    conn.exec_driver_sql(f"DROP TABLE IF EXISTS {tbl}")
            except Exception:
                pass

    Base.metadata.create_all(bind=engine)

    # Lightweight SQLite auto-migration for newly added columns
    with engine.begin() as conn:
        tables_to_check = [
            ("scraper_images", "dataset_id", "CHAR(32)"),
            ("scraper_sessions", "dataset_id", "CHAR(32)"),
            ("scraper_data_items", "dataset_id", "CHAR(32)"),
            ("scraper_visited_pages", "dataset_id", "CHAR(32)"),
            ("scraper_search_cursors", "dataset_id", "CHAR(32)"),
            ("scraper_schedules", "dataset_id", "CHAR(32)"),
            ("scraper_label_jobs", "dataset_id", "CHAR(32)"),
        ]
        for tbl, col, col_type in tables_to_check:
            try:
                res = conn.exec_driver_sql(f"PRAGMA table_info({tbl})").fetchall()
                existing_cols = [r[1] for r in res]
                if existing_cols and col not in existing_cols:
                    conn.exec_driver_sql(f"ALTER TABLE {tbl} ADD COLUMN {col} {col_type}")
                    if "category_id" in existing_cols:
                        conn.exec_driver_sql(f"UPDATE {tbl} SET {col} = category_id WHERE {col} IS NULL")
            except Exception:
                pass


# Auto-ensure tables exist on startup
init_db()


@contextmanager
def session_scope() -> Generator[Session, None, None]:
    """Provide a transactional scope around a series of operations."""
    session = SessionLocal()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency for DB sessions."""
    session = SessionLocal()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()
