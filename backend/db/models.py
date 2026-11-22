from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any
from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, synonym
from sqlalchemy.types import JSON, Uuid


class Base(DeclarativeBase):
    pass


class DatasetRow(Base):
    """Dataset / Collection to organize scraped media, training data, and permanent deduplication maps."""
    __tablename__ = "datasets"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(128), nullable=False, unique=True, index=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    ocr_type: Mapped[str] = mapped_column(String(64), nullable=False, default="general")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    sessions: Mapped[list[ScraperSessionRow]] = relationship(
        back_populates="dataset", cascade="all, delete-orphan"
    )
    images: Mapped[list[ScraperImageRow]] = relationship(
        back_populates="dataset", cascade="all, delete-orphan"
    )
    data_items: Mapped[list[ScraperDataRow]] = relationship(
        back_populates="dataset", cascade="all, delete-orphan"
    )
    hash_maps: Mapped[list[DatasetHashMapRow]] = relationship(
        back_populates="dataset", cascade="all, delete-orphan"
    )
    visited_pages: Mapped[list[ScraperVisitedPageRow]] = relationship(
        back_populates="dataset", cascade="all, delete-orphan"
    )
    search_cursors: Mapped[list[ScraperSearchCursorRow]] = relationship(
        back_populates="dataset", cascade="all, delete-orphan"
    )


# Backwards compatibility alias
ScraperCategoryRow = DatasetRow


class DatasetHashMapRow(Base):
    """
    Permanent deduplication memory for a dataset.
    Stores SHA-256 exact content hash, 64-bit dHash (phash), and source URL hash.
    IMPORTANT: Records in this table are NEVER deleted, even when images are deleted,
    guaranteeing that deleted images are NEVER re-downloaded from the internet again!
    """
    __tablename__ = "dataset_hash_maps"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    dataset_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("datasets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    content_hash: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    phash: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    source_url_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_currently_stored: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    first_seen_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    dataset: Mapped[DatasetRow] = relationship(back_populates="hash_maps")


class ScraperSessionRow(Base):
    """One scrape execution run, tracking status, seed, progress, and logs."""
    __tablename__ = "scraper_sessions"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    seed_url: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending", index=True)
    scrape_type: Mapped[str] = mapped_column(String(32), nullable=False, default="media")  # 'media' or 'structured'
    config_json: Mapped[dict[str, Any] | None] = mapped_column("config", JSON, nullable=True)
    dataset_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("datasets.id", ondelete="SET NULL"), nullable=True, index=True
    )
    image_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    items_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    pages_visited: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    stop_requested: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("0")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    dataset: Mapped[DatasetRow | None] = relationship(back_populates="sessions")
    category = synonym("dataset")
    images: Mapped[list[ScraperImageRow]] = relationship(
        back_populates="session", cascade="all, delete-orphan"
    )
    data_items: Mapped[list[ScraperDataRow]] = relationship(
        back_populates="session", cascade="all, delete-orphan"
    )

    @property
    def category_id(self) -> uuid.UUID | None:
        return self.dataset_id

    @category_id.setter
    def category_id(self, val: uuid.UUID | None) -> None:
        self.dataset_id = val


class ScraperImageRow(Base):
    """Individual scraped media asset with hashes, dimensions, context, licenses, and AI annotations."""
    __tablename__ = "scraper_images"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("scraper_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    dataset_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("datasets.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    source_url: Mapped[str] = mapped_column(Text, nullable=False)
    file_path: Mapped[str] = mapped_column(Text, nullable=False)
    content_hash: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    phash: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    alt_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    context_json: Mapped[dict[str, Any] | None] = mapped_column("context", JSON, nullable=True)
    file_size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    page_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    ground_truth: Mapped[str | None] = mapped_column(Text, nullable=True)
    gt_bbox: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    license: Mapped[str | None] = mapped_column(Text, nullable=True)
    license_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    provider: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )

    session: Mapped[ScraperSessionRow] = relationship(back_populates="images")
    dataset: Mapped[DatasetRow | None] = relationship(back_populates="images")
    category = synonym("dataset")

    @property
    def category_id(self) -> uuid.UUID | None:
        return self.dataset_id

    @category_id.setter
    def category_id(self, val: uuid.UUID | None) -> None:
        self.dataset_id = val


class ScraperDataRow(Base):
    """Structured text / article / data items extracted from web pages."""
    __tablename__ = "scraper_data_items"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("scraper_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    dataset_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("datasets.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    url: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str | None] = mapped_column(Text, nullable=True)
    markdown_content: Mapped[str | None] = mapped_column(Text, nullable=True)
    clean_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    metadata_json: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    fields_json: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    content_hash: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )

    session: Mapped[ScraperSessionRow] = relationship(back_populates="data_items")
    dataset: Mapped[DatasetRow | None] = relationship(back_populates="data_items")

    @property
    def category(self) -> DatasetRow | None:
        return self.dataset

    @property
    def category_id(self) -> uuid.UUID | None:
        return self.dataset_id

    @category_id.setter
    def category_id(self, val: uuid.UUID | None) -> None:
        self.dataset_id = val


class ScraperVisitedPageRow(Base):
    """Keeps track of visited pages per dataset to avoid re-crawling duplicate pages."""
    __tablename__ = "scraper_visited_pages"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    dataset_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("datasets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    url: Mapped[str] = mapped_column(Text, nullable=False)
    url_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    visited_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    dataset: Mapped[DatasetRow] = relationship(back_populates="visited_pages")

    @property
    def category_id(self) -> uuid.UUID:
        return self.dataset_id

    @category_id.setter
    def category_id(self, val: uuid.UUID) -> None:
        self.dataset_id = val


class ScraperSearchCursorRow(Base):
    """Persists search pagination offsets across sessions per dataset + engine + query."""
    __tablename__ = "scraper_search_cursors"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    dataset_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("datasets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    engine: Mapped[str] = mapped_column(String(32), nullable=False, default="bing")
    query: Mapped[str] = mapped_column(String(256), nullable=False)
    next_offset: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    dataset: Mapped[DatasetRow] = relationship(back_populates="search_cursors")

    @property
    def category_id(self) -> uuid.UUID:
        return self.dataset_id

    @category_id.setter
    def category_id(self, val: uuid.UUID) -> None:
        self.dataset_id = val


class ScraperScheduleRow(Base):
    """Recurring / automated scraper jobs that run in the background (cron / interval)."""
    __tablename__ = "scraper_schedules"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    dataset_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("datasets.id", ondelete="SET NULL"),
        nullable=True,
    )
    trigger_type: Mapped[str] = mapped_column(String(32), nullable=False, default="interval")  # 'interval' or 'cron'
    interval_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True, default=3600)
    cron_expression: Mapped[str | None] = mapped_column(String(64), nullable=True)  # e.g. "0 */6 * * *"
    is_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    config_json: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    total_runs: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    next_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    @property
    def category_id(self) -> uuid.UUID | None:
        return self.dataset_id

    @category_id.setter
    def category_id(self, val: uuid.UUID | None) -> None:
        self.dataset_id = val


class ScraperLabelJobRow(Base):
    """Background AI batch labeling job status and progress."""
    __tablename__ = "scraper_label_jobs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    dataset_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), nullable=True, index=True)
    session_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), nullable=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending")
    total: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    processed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    saved: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    failed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    @property
    def category_id(self) -> uuid.UUID | None:
        return self.dataset_id

    @category_id.setter
    def category_id(self, val: uuid.UUID | None) -> None:
        self.dataset_id = val
