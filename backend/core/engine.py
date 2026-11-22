from __future__ import annotations

import concurrent.futures
from datetime import UTC, datetime
from io import BytesIO
import itertools
import json
import logging
from pathlib import Path
import re
import threading
import time
from typing import Any
import uuid
import httpx
from bs4 import BeautifulSoup
from PIL import Image, UnidentifiedImageError
from sqlalchemy import or_

from config import Settings, get_settings
from core.crawler import collect_same_origin_links, extract_image_contexts, matches_keywords
from core.dedup import compute_content_hash, compute_phash, is_near_duplicate
from core.harvesters import (
    SOURCE_REGISTRY,
    build_google_images_url,
    harvest_google_browser,
    is_google_image_search_url,
)
from core.robots import is_robots_allowed
from core.security import is_safe_url
from core.structured import extract_structured_page_data
from db.models import (
    DatasetHashMapRow,
    DatasetRow,
    ScraperCategoryRow,
    ScraperDataRow,
    ScraperImageRow,
    ScraperSearchCursorRow,
    ScraperSessionRow,
    ScraperVisitedPageRow,
)
from db.session import session_scope

logger = logging.getLogger("omniscrape.engine")

_active_sessions: dict[str, threading.Event] = {}
_session_lock = threading.Lock()
_proxy_cycle = itertools.count()

_EXT_MAP = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/gif": "gif",
    "image/webp": "webp",
}
_MAX_DOWNLOAD_BYTES = 15 * 1024 * 1024  # 15 MB limit per file


def pick_proxy(settings: Settings) -> str | None:
    proxies = settings.scraper_proxy_list
    if not proxies:
        return None
    return proxies[next(_proxy_cycle) % len(proxies)]


def build_client(settings: Settings) -> httpx.Client:
    proxy = pick_proxy(settings)
    kwargs: dict[str, Any] = {
        "timeout": 20.0,
        "follow_redirects": True,
        "headers": {
            "User-Agent": (
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
            ),
            "Accept": "*/*",
        },
    }
    if proxy:
        kwargs["proxy"] = proxy
    return httpx.Client(**kwargs)


def generate_keyword_queries(base_keywords: list[str], ocr_type: str | None = None) -> list[str]:
    """Expand keywords to maximize search yield."""
    queries: list[str] = []
    if ocr_type == "odometer":
        qualifiers = ["", "digits", "display", "reading", "meter", "numbers", "close up", "dashboard", "counter", "km", "miles"]
    elif ocr_type == "license_plate":
        qualifiers = ["", "number plate", "car plate", "vehicle registration", "closeup", "front view", "rear view"]
    else:
        qualifiers = ["", "photo", "close up", "high resolution", "sample", "view"]

    for kw in base_keywords:
        cleaned = " ".join(kw.strip().split())
        if not cleaned:
            continue
        for q in qualifiers:
            combo = f"{cleaned} {q}".strip()
            if combo not in queries:
                queries.append(combo)

    return queries if queries else ["image"]


def reconcile_stale_sessions() -> int:
    """Reset any sessions that were left running or pending when server last shut down."""
    with session_scope() as db:
        rows = db.query(ScraperSessionRow).filter(ScraperSessionRow.status.in_(["pending", "running"])).all()
        for r in rows:
            r.status = "failed"
            r.error = "Interrupted by server restart."
            r.completed_at = datetime.now(UTC)
        return len(rows)


def start_scrape_session(
    settings: Settings,
    *,
    seed_url: str | None = None,
    keywords: str = "",
    scrape_type: str = "media",
    category_id: str | None = None,
    max_images: int = 100,
    max_pages: int = 20,
    depth: int = 1,
    sources: list[str] | None = None,
    max_per_source: int | None = None,
    custom_selectors: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Create and trigger a new scraping session."""
    seed_clean = (seed_url or "").strip()
    kw_clean = keywords.strip()

    if not seed_clean and not kw_clean:
        raise ValueError("Either a Seed URL or Search Keywords must be provided.")

    if not seed_clean:
        seed_clean = f"auto:{kw_clean}"

    cat_uuid = uuid.UUID(category_id) if category_id else None

    with _session_lock:
        with session_scope() as db:
            if cat_uuid:
                if not db.query(ScraperCategoryRow).filter_by(id=cat_uuid).first():
                    raise ValueError(f"Category {category_id} not found.")

            active_count = (
                db.query(ScraperSessionRow)
                .filter(ScraperSessionRow.status.in_(["pending", "running"]))
                .count()
            )
            if active_count >= settings.scraper_max_concurrent_sessions:
                raise RuntimeError(
                    f"Maximum concurrent scraping sessions ({settings.scraper_max_concurrent_sessions}) reached. "
                    "Please wait or stop an active session."
                )

            config = {
                "keywords": kw_clean,
                "scrape_type": scrape_type,
                "category_id": category_id,
                "max_images": max_images,
                "max_pages": max_pages,
                "depth": depth,
                "sources": sources,
                "max_per_source": max_per_source,
                "custom_selectors": custom_selectors,
            }

            session_row = ScraperSessionRow(
                seed_url=seed_clean,
                status="pending",
                scrape_type=scrape_type,
                config_json=config,
                category_id=cat_uuid,
            )
            db.add(session_row)
            db.flush()
            session_id = str(session_row.id)

    stop_event = threading.Event()
    _active_sessions[session_id] = stop_event

    thread = threading.Thread(
        target=_run_session_worker,
        args=(session_id, config, settings),
        daemon=True,
    )
    thread.start()

    return {
        "id": session_id,
        "seed_url": seed_clean,
        "status": "pending",
        "scrape_type": scrape_type,
        "config": config,
        "category_id": category_id,
        "image_count": 0,
        "items_count": 0,
        "pages_visited": 0,
        "error": None,
        "created_at": datetime.now(UTC).isoformat(),
    }


def stop_scrape_session(session_id: str) -> bool:
    """Request graceful stop for an in-progress session."""
    ev = _active_sessions.get(session_id)
    if ev:
        ev.set()
    try:
        with session_scope() as db:
            row = db.query(ScraperSessionRow).filter_by(id=uuid.UUID(session_id)).first()
            if row:
                row.stop_requested = True
    except Exception:
        pass
    return True


def _run_session_worker(session_id: str, config: dict[str, Any], settings: Settings) -> None:
    """Main background execution loop."""
    sess_uuid = uuid.UUID(session_id)
    stop_event = _active_sessions.get(session_id, threading.Event())
    out_dir = settings.scraped_dir / session_id
    out_dir.mkdir(parents=True, exist_ok=True)

    with session_scope() as db:
        row = db.query(ScraperSessionRow).filter_by(id=sess_uuid).first()
        if not row:
            return
        row.status = "running"
        seed_url = row.seed_url
        category_uuid = row.category_id

    scrape_type = config.get("scrape_type", "media")
    raw_kw = config.get("keywords", "")
    keywords = [k.strip().lower() for k in re.split(r"[,\s]+", raw_kw) if k.strip()]
    max_images = int(config.get("max_images") or 100)
    max_pages = int(config.get("max_pages") or 20)
    depth = int(config.get("depth") or 1)

    images_saved = 0
    items_saved = 0
    pages_visited = 0
    error_msg: str | None = None
    final_status = "completed"

    existing_hashes: set[str] = set()
    existing_phashes: list[str] = []
    visited_urls: set[str] = set()

    # Preload deduplication state from permanent Dataset Hash Map (including deleted images)
    if category_uuid:
        with session_scope() as db:
            for (h,) in db.query(DatasetHashMapRow.content_hash).filter_by(dataset_id=category_uuid).all():
                existing_hashes.add(h)
            for (ph,) in db.query(DatasetHashMapRow.phash).filter_by(dataset_id=category_uuid).filter(DatasetHashMapRow.phash.isnot(None)).all():
                existing_phashes.append(ph)
            for (uh,) in db.query(DatasetHashMapRow.source_url_hash).filter_by(dataset_id=category_uuid).filter(DatasetHashMapRow.source_url_hash.isnot(None)).all():
                visited_urls.add(uh)
            # Also include any image rows that may pre-date the hash map table
            for (h,) in db.query(ScraperImageRow.content_hash).filter_by(dataset_id=category_uuid).all():
                existing_hashes.add(h)
            for (ph,) in db.query(ScraperImageRow.phash).filter_by(dataset_id=category_uuid).filter(ScraperImageRow.phash.isnot(None)).all():
                if ph not in existing_phashes:
                    existing_phashes.append(ph)
            for (vh,) in db.query(ScraperVisitedPageRow.url_hash).filter_by(dataset_id=category_uuid).all():
                visited_urls.add(vh)

    client = build_client(settings)

    try:
        if scrape_type == "structured":
            # Structured Web Scraping (Readability, Markdown, Meta, Custom Selectors)
            frontier = [seed_url] if is_safe_url(seed_url) else []
            custom_selectors = config.get("custom_selectors")

            for current_depth in range(depth + 1):
                if stop_event.is_set() or pages_visited >= max_pages:
                    break
                next_frontier = []
                for url in frontier:
                    if stop_event.is_set() or pages_visited >= max_pages:
                        break
                    if not is_safe_url(url):
                        continue
                    try:
                        resp = client.get(url, timeout=15.0)
                        pages_visited += 1
                        if resp.status_code == 200 and "text/html" in resp.headers.get("content-type", ""):
                            parsed_data = extract_structured_page_data(resp.text, url, custom_selectors)
                            c_hash = compute_content_hash(resp.content)
                            if c_hash not in existing_hashes:
                                existing_hashes.add(c_hash)
                                with session_scope() as db:
                                    db.add(ScraperDataRow(
                                        session_id=sess_uuid,
                                        category_id=category_uuid,
                                        url=url,
                                        title=parsed_data.get("title"),
                                        markdown_content=parsed_data.get("markdown"),
                                        clean_text=parsed_data.get("clean_text"),
                                        metadata_json={
                                            "description": parsed_data.get("description"),
                                            "canonical": parsed_data.get("canonical"),
                                            "opengraph": parsed_data.get("opengraph"),
                                            "json_ld": parsed_data.get("json_ld"),
                                        },
                                        fields_json=parsed_data.get("custom_fields"),
                                        content_hash=c_hash,
                                    ))
                                items_saved += 1

                            # Crawl deeper
                            if current_depth < depth:
                                soup = BeautifulSoup(resp.text, "html.parser")
                                links = collect_same_origin_links(soup, url)
                                next_frontier.extend(l for l in links if l not in visited_urls)
                    except Exception as crawl_err:
                        logger.debug("Page fetch error %s: %s", url, crawl_err)

                frontier = next_frontier
        else:
            # Media / Image Harvester & Spider
            ocr_type = "general"
            if category_uuid:
                with session_scope() as db:
                    cat_row = db.query(ScraperCategoryRow).filter_by(id=category_uuid).first()
                    if cat_row:
                        ocr_type = cat_row.ocr_type

            is_auto = not seed_url or seed_url.startswith("auto:")
            if is_auto:
                # Multi-Source Autonomous Harvester (Bing, Wikimedia, Openverse, DuckDuckGo, Flickr)
                queries = generate_keyword_queries(keywords, ocr_type)
                enabled = config.get("sources") or settings.scraper_enabled_source_list
                enabled_sources = [s for s in enabled if s in SOURCE_REGISTRY]
                max_per_source = config.get("max_per_source")

                for query in queries:
                    if stop_event.is_set() or images_saved >= max_images:
                        break
                    for source_name in enabled_sources:
                        if stop_event.is_set() or images_saved >= max_images:
                            break
                        spec = SOURCE_REGISTRY[source_name]

                        # Check cursor
                        offset = 0
                        if category_uuid:
                            with session_scope() as db:
                                cursor_row = db.query(ScraperSearchCursorRow).filter_by(
                                    dataset_id=category_uuid, engine=spec.name, query=query.lower()
                                ).first()
                                if cursor_row:
                                    offset = cursor_row.next_offset

                        consecutive_empty = 0
                        source_saved = 0
                        while images_saved < max_images and not stop_event.is_set():
                            items, next_offset = spec.harvester(client, query, offset, spec.step)
                            pages_visited += 1
                            if not items:
                                consecutive_empty += 1
                                if consecutive_empty >= 2:
                                    break
                            else:
                                consecutive_empty = 0
                                offset = next_offset
                                if category_uuid:
                                    with session_scope() as db:
                                        c_row = db.query(ScraperSearchCursorRow).filter_by(
                                            dataset_id=category_uuid, engine=spec.name, query=query.lower()
                                        ).first()
                                        if c_row:
                                            c_row.next_offset = next_offset
                                        else:
                                            db.add(ScraperSearchCursorRow(
                                                dataset_id=category_uuid, engine=spec.name, query=query.lower(), next_offset=next_offset
                                            ))

                                # Download candidate batch concurrently
                                saved_count = _download_candidate_batch(
                                    client, items, out_dir, sess_uuid, category_uuid,
                                    existing_hashes, existing_phashes, max_images - images_saved,
                                    stop_event,
                                )
                                images_saved += saved_count
                                source_saved += saved_count

                            if max_per_source and source_saved >= max_per_source:
                                break
                            if offset > 3000:
                                break
                            time.sleep(settings.scraper_request_delay_ms / 1000.0)

            elif is_google_image_search_url(seed_url):
                # Google Images via Playwright Chromium
                items, _ = harvest_google_browser(
                    seed_url=seed_url,
                    max_images=max_images,
                    max_pages=max_pages,
                    headless=settings.scraper_browser_headless,
                    executable_path=settings.scraper_browser_executable_path,
                    stop_event=stop_event,
                )
                pages_visited += 1
                images_saved += _download_candidate_batch(
                    client, items, out_dir, sess_uuid, category_uuid,
                    existing_hashes, existing_phashes, max_images, stop_event
                )
            else:
                # Direct website crawler & spider
                frontier = [seed_url] if is_safe_url(seed_url) else []
                for current_depth in range(depth + 1):
                    if stop_event.is_set() or images_saved >= max_images or pages_visited >= max_pages:
                        break
                    next_frontier = []
                    for page_url in frontier:
                        if stop_event.is_set() or images_saved >= max_images or pages_visited >= max_pages:
                            break
                        if not is_safe_url(page_url):
                            continue
                        try:
                            if settings.scraper_respect_robots and not is_robots_allowed(page_url, client):
                                continue
                            resp = client.get(page_url, timeout=12.0)
                            pages_visited += 1
                            if resp.status_code == 200 and "text/html" in resp.headers.get("content-type", ""):
                                soup = BeautifulSoup(resp.text, "html.parser")
                                contexts = extract_image_contexts(soup, page_url)
                                # Filter matching keywords if specified
                                if keywords:
                                    contexts = [c for c in contexts if matches_keywords(c, keywords)]
                                saved_count = _download_candidate_batch(
                                    client, contexts, out_dir, sess_uuid, category_uuid,
                                    existing_hashes, existing_phashes, max_images - images_saved, stop_event
                                )
                                images_saved += saved_count

                                if current_depth < depth:
                                    links = collect_same_origin_links(soup, page_url)
                                    next_frontier.extend(links)
                        except Exception as e:
                            logger.debug("Crawl error on %s: %s", page_url, e)
                        time.sleep(settings.scraper_request_delay_ms / 1000.0)

                    frontier = next_frontier

    except Exception as exc:
        final_status = "failed"
        error_msg = str(exc)[:2000]
        logger.exception("Scraper session %s crashed: %s", session_id, exc)
    finally:
        if stop_event.is_set():
            final_status = "stopped"
        with session_scope() as db:
            row = db.query(ScraperSessionRow).filter_by(id=sess_uuid).first()
            if row:
                row.status = final_status
                row.image_count = images_saved
                row.items_count = items_saved
                row.pages_visited = pages_visited
                row.error = error_msg
                row.completed_at = datetime.now(UTC)
        _active_sessions.pop(session_id, None)


def _download_candidate_batch(
    client: httpx.Client,
    items: list[dict[str, Any]],
    out_dir: Path,
    session_id: uuid.UUID,
    category_id: uuid.UUID | None,
    existing_hashes: set[str],
    existing_phashes: list[str],
    limit_remaining: int,
    stop_event: threading.Event,
) -> int:
    """Download images in parallel, verify content, calculate phash, and insert into DB."""
    if limit_remaining <= 0 or not items:
        return 0

    saved = 0
    save_lock = threading.Lock()

    def process_item(item: dict[str, Any]) -> None:
        nonlocal saved
        if stop_event.is_set() or saved >= limit_remaining:
            return
        url = item.get("url")
        if not url or not is_safe_url(url):
            return

        try:
            resp = client.get(url, timeout=12.0)
            if resp.status_code != 200 or len(resp.content) > _MAX_DOWNLOAD_BYTES:
                return

            # Verify image content
            with Image.open(BytesIO(resp.content)) as raw_img:
                raw_img.verify()

            # Convert to WebP format for optimal size and standardization
            with Image.open(BytesIO(resp.content)) as img:
                w, h = img.size
                if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
                    converted = img.convert("RGBA")
                else:
                    converted = img.convert("RGB")

                webp_buffer = BytesIO()
                converted.save(webp_buffer, format="WEBP", quality=90, method=6)
                webp_bytes = webp_buffer.getvalue()

            c_hash = compute_content_hash(webp_bytes)
            with save_lock:
                if c_hash in existing_hashes:
                    return
                existing_hashes.add(c_hash)

            ph = compute_phash(webp_bytes)
            with save_lock:
                if ph and is_near_duplicate(ph, existing_phashes):
                    return  # Drop near-duplicate!
                if ph:
                    existing_phashes.append(ph)

            file_name = f"{uuid.uuid4().hex[:12]}.webp"
            file_path = out_dir / file_name
            file_path.write_bytes(webp_bytes)

            with save_lock:
                if saved >= limit_remaining:
                    file_path.unlink(missing_ok=True)
                    return

                with session_scope() as db:
                    db.add(ScraperImageRow(
                        session_id=session_id,
                        dataset_id=category_id,
                        source_url=url,
                        file_path=str(file_path),
                        content_hash=c_hash,
                        phash=ph,
                        alt_text=item.get("alt"),
                        context_json={
                            "figcaption": item.get("figcaption"),
                            "heading": item.get("heading"),
                        },
                        file_size_bytes=len(webp_bytes),
                        width=w,
                        height=h,
                        page_url=item.get("page_url"),
                        provider=item.get("source"),
                        license=item.get("license"),
                        license_url=item.get("license_url"),
                    ))

                    # Permanent Dataset Hash Map entry:
                    # Retained permanently even if user deletes the image so it is never re-scraped
                    if category_id:
                        import hashlib
                        url_hash = hashlib.sha256(url.encode("utf-8")).hexdigest()
                        # Upsert or add
                        db.add(DatasetHashMapRow(
                            dataset_id=category_id,
                            content_hash=c_hash,
                            phash=ph,
                            source_url_hash=url_hash,
                            source_url=url,
                            is_currently_stored=True,
                        ))
                saved += 1
        except Exception:
            return

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as executor:
        futures = [executor.submit(process_item, it) for it in items[:limit_remaining * 2]]
        concurrent.futures.wait(futures)

    return saved
