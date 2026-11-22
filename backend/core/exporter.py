from __future__ import annotations

import csv
import io
import json
import zipfile
from pathlib import Path
from typing import Any
from db.models import ScraperDataRow, ScraperImageRow
from db.session import session_scope


def export_images_to_json(images: list[ScraperImageRow]) -> str:
    """Format image records as formatted JSON."""
    data = []
    for img in images:
        data.append({
            "id": str(img.id),
            "source_url": img.source_url,
            "page_url": img.page_url,
            "width": img.width,
            "height": img.height,
            "file_size_bytes": img.file_size_bytes,
            "content_hash": img.content_hash,
            "phash": img.phash,
            "alt_text": img.alt_text,
            "ground_truth": img.ground_truth,
            "gt_bbox": img.gt_bbox,
            "provider": img.provider,
            "license": img.license,
            "license_url": img.license_url,
            "created_at": img.created_at.isoformat() if img.created_at else None,
        })
    return json.dumps(data, indent=2)


def export_images_to_csv(images: list[ScraperImageRow]) -> str:
    """Format image records as CSV table."""
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "id", "source_url", "page_url", "width", "height", "file_size_bytes",
        "ground_truth", "gt_bbox", "provider", "license", "created_at"
    ])
    for img in images:
        writer.writerow([
            str(img.id),
            img.source_url,
            img.page_url or "",
            img.width or "",
            img.height or "",
            img.file_size_bytes,
            img.ground_truth or "",
            json.dumps(img.gt_bbox) if img.gt_bbox else "",
            img.provider or "",
            img.license or "",
            img.created_at.isoformat() if img.created_at else "",
        ])
    return output.getvalue()


def create_images_zip_archive(images: list[ScraperImageRow]) -> io.BytesIO:
    """Package media files on disk + manifest.json into a downloadable in-memory ZIP archive."""
    buf = io.BytesIO()
    manifest_entries = []

    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for idx, img in enumerate(images):
            p = Path(img.file_path)
            if p.exists():
                ext = p.suffix.lower() or ".jpg"
                archive_name = f"images/{idx + 1:04d}_{img.id}{ext}"
                zf.write(p, arcname=archive_name)
                manifest_entries.append({
                    "id": str(img.id),
                    "filename": archive_name,
                    "source_url": img.source_url,
                    "ground_truth": img.ground_truth,
                    "gt_bbox": img.gt_bbox,
                    "width": img.width,
                    "height": img.height,
                    "license": img.license,
                    "provider": img.provider,
                })

        # Add manifest
        manifest_json = json.dumps({"total": len(manifest_entries), "items": manifest_entries}, indent=2)
        zf.writestr("manifest.json", manifest_json)

    buf.seek(0)
    return buf


def export_data_to_json(items: list[ScraperDataRow]) -> str:
    """Export structured scraped articles / web data to JSON."""
    data = []
    for it in items:
        data.append({
            "id": str(it.id),
            "url": it.url,
            "title": it.title,
            "markdown": it.markdown_content,
            "clean_text": it.clean_text,
            "metadata": it.metadata_json,
            "custom_fields": it.fields_json,
            "created_at": it.created_at.isoformat() if it.created_at else None,
        })
    return json.dumps(data, indent=2)
