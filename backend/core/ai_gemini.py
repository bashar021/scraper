from __future__ import annotations

import base64
import json
import logging
import os
import re
import threading
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
import httpx

from config import Settings, get_settings
from db.models import ScraperCategoryRow, ScraperImageRow, ScraperLabelJobRow
from db.session import session_scope

logger = logging.getLogger("omniscrape.gemini")

DEFAULT_GEMINI_PROMPTS = [
    {
        "id": "odometer_reading",
        "name": "Odometer Digits & Bounding Box",
        "prompt": (
            "Read the numeric odometer or mileage reading from this image and detect its 2D bounding box.\n"
            "Return JSON ONLY:\n"
            '{\n  "ground_truth": "<numeric digits>",\n  "box_2d": [ymin, xmin, ymax, xmax]\n}\n'
            "where box_2d is [ymin, xmin, ymax, xmax] in normalized coordinates from 0 to 1000.\n"
            'If no readable digits exist, return {"ground_truth": null, "box_2d": null}.'
        ),
    },
    {
        "id": "all_text_ocr",
        "name": "Full Visible OCR Text",
        "prompt": (
            "Perform OCR on this image. Extract all visible text accurately line by line.\n"
            "Return JSON:\n"
            '{\n  "ground_truth": "<all extracted text>",\n  "box_2d": [ymin, xmin, ymax, xmax]\n}'
        ),
    },
    {
        "id": "invoice_total",
        "name": "Invoice / Bill Total Amount",
        "prompt": (
            "Extract the total amount / grand total from this document or receipt.\n"
            'Return JSON: {"ground_truth": "<total amount>", "box_2d": [ymin, xmin, ymax, xmax]}'
        ),
    },
    {
        "id": "license_plate",
        "name": "License Plate Number",
        "prompt": (
            "Detect the vehicle license plate number in this image.\n"
            'Return JSON: {"ground_truth": "<plate text>", "box_2d": [ymin, xmin, ymax, xmax]}'
        ),
    },
    {
        "id": "custom",
        "name": "Custom Key Value Extraction",
        "prompt": (
            "Extract the primary data or text from this image and its boundary.\n"
            'Return JSON: {"ground_truth": "<value>", "box_2d": [ymin, xmin, ymax, xmax]}'
        ),
    },
]

AVAILABLE_GEMINI_MODELS = [
    {"id": "gemini-3.5-flash-lite", "name": "Gemini 3.5 Flash Lite (Fast & Efficient)"},
    {"id": "gemini-3.5-flash", "name": "Gemini 3.5 Flash (High Precision)"},
    {"id": "gemini-3-flash-preview", "name": "Gemini 3 Flash Preview"},
]

_active_label_jobs: dict[str, threading.Event] = {}


def normalize_bbox(box_data: Any, image_width: int | None, image_height: int | None) -> dict[str, Any] | None:
    """Normalize bounding box to absolute pixel coordinates {x1, y1, x2, y2}."""
    ymin, xmin, ymax, xmax = None, None, None, None
    if isinstance(box_data, (list, tuple)) and len(box_data) == 4:
        try:
            ymin, xmin, ymax, xmax = float(box_data[0]), float(box_data[1]), float(box_data[2]), float(box_data[3])
        except (ValueError, TypeError):
            return None
    elif isinstance(box_data, dict):
        try:
            if all(k in box_data for k in ("ymin", "xmin", "ymax", "xmax")):
                ymin = float(box_data["ymin"])
                xmin = float(box_data["xmin"])
                ymax = float(box_data["ymax"])
                xmax = float(box_data["xmax"])
            elif all(k in box_data for k in ("x1", "y1", "x2", "y2")):
                xmin = float(box_data["x1"])
                ymin = float(box_data["y1"])
                xmax = float(box_data["x2"])
                ymax = float(box_data["y2"])
        except (ValueError, TypeError):
            return None

    if ymin is None or xmin is None or ymax is None or xmax is None:
        return None

    w = float(image_width or 1000)
    h = float(image_height or 1000)
    max_val = max(abs(ymin), abs(xmin), abs(ymax), abs(xmax))

    if max_val <= 1.0:
        x1 = min(xmin, xmax) * w
        x2 = max(xmin, xmax) * w
        y1 = min(ymin, ymax) * h
        y2 = max(ymin, ymax) * h
    elif max_val <= 1000.0:
        x1 = (min(xmin, xmax) / 1000.0) * w
        x2 = (max(xmin, xmax) / 1000.0) * w
        y1 = (min(ymin, ymax) / 1000.0) * h
        y2 = (max(ymin, ymax) / 1000.0) * h
    else:
        x1 = min(xmin, xmax)
        x2 = max(xmin, xmax)
        y1 = min(ymin, ymax)
        y2 = max(ymin, ymax)

    return {
        "x1": round(x1, 2),
        "y1": round(y1, 2),
        "x2": round(x2, 2),
        "y2": round(y2, 2),
        "confidence": 0.95,
        "label": "gemini",
    }


def call_gemini_extract(
    settings: Settings,
    image_bytes: bytes,
    mime_type: str = "image/jpeg",
    prompt: str = "",
    api_key: str | None = None,
    model: str | None = None,
    image_width: int | None = None,
    image_height: int | None = None,
) -> dict[str, Any]:
    """Call Google Gemini Generative Language API directly for vision extraction."""
    key = api_key or settings.gemini_api_key or os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
    if not key:
        raise ValueError("Gemini API key is not configured. Add it in Settings or set GEMINI_API_KEY.")

    chosen_model = (model or settings.gemini_model or "gemini-3.5-flash-lite").strip()
    if chosen_model.startswith("models/"):
        chosen_model = chosen_model[len("models/"):]
    if chosen_model in ("gemini-2.5-flash", "gemini-2.5-flash-lite"):
        chosen_model = "gemini-3.5-flash-lite"

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{chosen_model}:generateContent?key={key}"
    b64_data = base64.b64encode(image_bytes).decode("utf-8")

    payload = {
        "contents": [
            {
                "parts": [
                    {"text": prompt or DEFAULT_GEMINI_PROMPTS[0]["prompt"]},
                    {
                        "inline_data": {
                            "mime_type": mime_type,
                            "data": b64_data,
                        }
                    },
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0.1,
            "maxOutputTokens": 2048,
        },
    }

    with httpx.Client(timeout=30.0) as client:
        resp = client.post(url, json=payload)
        if resp.status_code != 200:
            raise RuntimeError(f"Gemini API request failed with HTTP {resp.status_code}: {resp.text}")
        data = resp.json()

    # Parse response
    candidates = data.get("candidates", [])
    if not candidates:
        return {"extracted_value": "", "bbox": None, "model": chosen_model, "raw_response": str(data)}

    text_parts = []
    for part in candidates[0].get("content", {}).get("parts", []):
        if "text" in part:
            text_parts.append(part["text"])

    raw_text = "\n".join(text_parts).strip()
    extracted_val = raw_text
    bbox_dict = None

    # Parse JSON if output was structured
    clean = raw_text
    if clean.startswith("```"):
        lines = clean.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].startswith("```"):
            lines = lines[:-1]
        clean = "\n".join(lines).strip()

    try:
        parsed_json = json.loads(clean)
        if isinstance(parsed_json, dict):
            extracted_val = str(parsed_json.get("ground_truth") or "")
            box_data = parsed_json.get("box_2d") or parsed_json.get("bbox")
            if box_data:
                bbox_dict = normalize_bbox(box_data, image_width, image_height)
    except Exception:
        # Fallback regex search for json block
        m = re.search(r"\{[\s\S]*\}", clean)
        if m:
            try:
                pj = json.loads(m.group(0))
                if isinstance(pj, dict):
                    extracted_val = str(pj.get("ground_truth") or "")
                    box_data = pj.get("box_2d") or pj.get("bbox")
                    if box_data:
                        bbox_dict = normalize_bbox(box_data, image_width, image_height)
            except Exception:
                pass

    return {
        "extracted_value": extracted_val or raw_text,
        "bbox": bbox_dict,
        "model": chosen_model,
        "prompt": prompt,
    }


def start_label_job(
    settings: Settings,
    *,
    category_id: str | None = None,
    session_id: str | None = None,
    prompt: str | None = None,
    model: str | None = None,
    api_key: str | None = None,
    limit: int | None = None,
) -> dict[str, Any]:
    """Spawn a background AI labeling worker to annotate images."""
    import uuid
    cat_uuid = uuid.UUID(category_id) if category_id else None
    sess_uuid = uuid.UUID(session_id) if session_id else None

    with session_scope() as db:
        q = db.query(ScraperImageRow.id).filter(
            (ScraperImageRow.ground_truth.is_(None)) | (ScraperImageRow.ground_truth == "")
        )
        if cat_uuid:
            q = q.filter(ScraperImageRow.category_id == cat_uuid)
        if sess_uuid:
            q = q.filter(ScraperImageRow.session_id == sess_uuid)
        q = q.order_by(ScraperImageRow.created_at.asc())
        if limit and limit > 0:
            q = q.limit(limit)
        image_ids = [str(r[0]) for r in q.all()]

        job_row = ScraperLabelJobRow(
            category_id=cat_uuid,
            session_id=sess_uuid,
            status="pending",
            total=len(image_ids),
        )
        db.add(job_row)
        db.flush()
        job_id = str(job_row.id)

    stop_event = threading.Event()
    _active_label_jobs[job_id] = stop_event

    t = threading.Thread(
        target=_run_label_job,
        args=(job_id, image_ids, prompt, model, api_key, settings),
        daemon=True,
    )
    t.start()

    return {
        "id": job_id,
        "status": "pending",
        "total": len(image_ids),
        "processed": 0,
        "saved": 0,
        "failed": 0,
    }


def _run_label_job(
    job_id: str,
    image_ids: list[str],
    prompt: str | None,
    model: str | None,
    api_key: str | None,
    settings: Settings,
) -> None:
    import uuid
    job_uuid = uuid.UUID(job_id)
    stop_event = _active_label_jobs.get(job_id)
    processed = saved = failed = 0
    final_status = "completed"
    error: str | None = None

    def update_job(**fields: Any) -> None:
        with session_scope() as db:
            row = db.query(ScraperLabelJobRow).filter_by(id=job_uuid).first()
            if row:
                for k, v in fields.items():
                    setattr(row, k, v)

    try:
        update_job(status="running")
        effective_prompt = (prompt or "").strip() or DEFAULT_GEMINI_PROMPTS[0]["prompt"]
        for img_id in image_ids:
            if stop_event and stop_event.is_set():
                final_status = "stopped"
                break
            try:
                with session_scope() as db:
                    img_row = db.query(ScraperImageRow).filter_by(id=uuid.UUID(img_id)).first()
                    if not img_row:
                        continue
                    p = Path(img_row.file_path)
                    w, h = img_row.width, img_row.height
                if not p.exists():
                    failed += 1
                    processed += 1
                    continue

                res = call_gemini_extract(
                    settings=settings,
                    image_bytes=p.read_bytes(),
                    mime_type="image/jpeg",
                    prompt=effective_prompt,
                    api_key=api_key,
                    model=model,
                    image_width=w,
                    image_height=h,
                )
                val = str(res.get("extracted_value") or "").strip()
                if val:
                    with session_scope() as db:
                        row = db.query(ScraperImageRow).filter_by(id=uuid.UUID(img_id)).first()
                        if row:
                            row.ground_truth = val
                            if res.get("bbox"):
                                row.gt_bbox = res.get("bbox")
                    saved += 1
                else:
                    failed += 1
            except Exception as e:
                logger.warning("Batch label error on %s: %s", img_id, e)
                failed += 1
            processed += 1
            if processed % 5 == 0:
                update_job(processed=processed, saved=saved, failed=failed)
    except Exception as exc:
        final_status = "failed"
        error = str(exc)[:2000]
    finally:
        update_job(
            status=final_status,
            processed=processed,
            saved=saved,
            failed=failed,
            error=error,
            completed_at=datetime.now(UTC),
        )
        _active_label_jobs.pop(job_id, None)


def stop_label_job(job_id: str) -> bool:
    ev = _active_label_jobs.get(job_id)
    if ev:
        ev.set()
        return True
    return False
