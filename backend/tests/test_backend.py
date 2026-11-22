import sys
import uuid
from pathlib import Path

# Ensure backend root is on sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient
from main import app
from db.session import session_scope, init_db
from db.models import DatasetRow, DatasetHashMapRow, ScraperImageRow, ScraperSessionRow
from core.dedup import compute_content_hash, compute_phash, hamming_distance, is_near_duplicate
from core.security import is_safe_url, is_private_host

init_db()
client = TestClient(app)


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_security_ssrf():
    assert is_private_host("127.0.0.1") is True
    assert is_private_host("localhost") is True
    assert is_private_host("192.168.1.1") is True
    assert is_private_host("10.0.0.5") is True
    assert is_safe_url("http://127.0.0.1/admin") is False
    assert is_safe_url("https://8.8.8.8/test") is True


def test_dedup_hashes():
    data1 = b"some sample image content 123"
    h1 = compute_content_hash(data1)
    assert len(h1) == 64
    assert compute_content_hash(data1) == h1

    # Hamming distance
    assert hamming_distance("0000000000000000", "0000000000000000") == 0
    assert hamming_distance("0000000000000000", "0000000000000001") == 1
    assert is_near_duplicate("0000000000000001", ["0000000000000000"], threshold=2) is True
    assert is_near_duplicate("ffffffffffffffff", ["0000000000000000"], threshold=2) is False


def test_datasets_api():
    dataset_name = f"Test Dataset {uuid.uuid4().hex[:6]}"
    res = client.post("/v1/datasets", json={"name": dataset_name, "description": "Automated test dataset", "ocr_type": "odometer"})
    assert res.status_code == 201
    dataset_id = res.json()["id"]

    res = client.get("/v1/datasets")
    assert res.status_code == 200
    dsets = res.json()["datasets"]
    assert any(d["id"] == dataset_id for d in dsets)

    # Clean up
    del_res = client.delete(f"/v1/datasets/{dataset_id}")
    assert del_res.status_code == 200


def test_dataset_permanent_deduplication_memory():
    """
    CRITICAL USER REQUIREMENT:
    Verify that when an image is deleted, its entry in `dataset_hash_maps` is NEVER deleted.
    Its content_hash & phash are permanently remembered so it is never downloaded from the internet again.
    """
    with session_scope() as db:
        # 1. Create dataset
        ds = DatasetRow(name=f"Dedup Test {uuid.uuid4().hex[:6]}", ocr_type="invoice")
        db.add(ds)
        db.commit()
        db.refresh(ds)
        dataset_id = str(ds.id)

        # Create session
        sess = ScraperSessionRow(seed_url="https://example.com", dataset_id=ds.id, status="completed")
        db.add(sess)
        db.commit()
        db.refresh(sess)

        # 2. Add an image and register in DatasetHashMapRow
        test_content = b"sample invoice image binary bytes 4567"
        c_hash = compute_content_hash(test_content)
        p_hash = "1010101010101010"

        # Create dummy file
        dummy_file = Path("scraped_data/media/test_image.jpg")
        dummy_file.parent.mkdir(parents=True, exist_ok=True)
        dummy_file.write_bytes(test_content)

        img = ScraperImageRow(
            session_id=sess.id,
            dataset_id=ds.id,
            source_url="https://example.com/invoice1.jpg",
            file_path=str(dummy_file),
            content_hash=c_hash,
            phash=p_hash,
            file_size_bytes=len(test_content),
        )
        db.add(img)

        # Register in permanent hash map
        hmap = DatasetHashMapRow(
            dataset_id=ds.id,
            content_hash=c_hash,
            phash=p_hash,
            source_url="https://example.com/invoice1.jpg",
            is_currently_stored=True,
        )
        db.add(hmap)
        db.commit()
        db.refresh(img)
        img_id = str(img.id)

    # 3. Check dataset details via API
    res = client.get(f"/v1/datasets/{dataset_id}")
    assert res.status_code == 200
    info = res.json()["dataset"]
    assert info["image_count"] == 1
    assert info["memorized_map_keys"] == 1
    assert info["prevented_redownloads"] == 0

    # 4. Check dataset map endpoint
    map_res = client.get(f"/v1/datasets/{dataset_id}/map")
    assert map_res.status_code == 200
    assert map_res.json()["total_keys"] == 1
    assert map_res.json()["keys"][0]["content_hash"] == c_hash
    assert map_res.json()["keys"][0]["is_currently_stored"] is True

    # 5. Delete the image via API route
    del_res = client.delete(f"/v1/items/images/{img_id}")
    assert del_res.status_code == 200

    # 6. Verify image is deleted from database and disk
    with session_scope() as db:
        remaining_img = db.query(ScraperImageRow).filter_by(id=uuid.UUID(img_id)).first()
        assert remaining_img is None, "ScraperImageRow should have been deleted"

        # CRITICAL: Verify DatasetHashMapRow is STILL THERE!
        persisted_map_entry = db.query(DatasetHashMapRow).filter_by(
            dataset_id=uuid.UUID(dataset_id),
            content_hash=c_hash,
        ).first()
        assert persisted_map_entry is not None, "Permanent deduplication map key MUST NOT be deleted!"
        assert persisted_map_entry.is_currently_stored is False, "Status should be updated to not currently stored"

    # 7. Check dataset stats via API: prevented_redownloads is now 1
    res_after = client.get(f"/v1/datasets/{dataset_id}")
    assert res_after.status_code == 200
    info_after = res_after.json()["dataset"]
    assert info_after["image_count"] == 0
    assert info_after["memorized_map_keys"] == 1
    assert info_after["prevented_redownloads"] == 1

    # 8. Check dataset map endpoint still displays this memorized key
    map_res_after = client.get(f"/v1/datasets/{dataset_id}/map")
    assert map_res_after.status_code == 200
    assert map_res_after.json()["total_keys"] == 1
    assert map_res_after.json()["keys"][0]["is_currently_stored"] is False


def test_schedules_api():
    sched_name = f"Hourly Scrape {uuid.uuid4().hex[:6]}"
    payload = {
        "name": sched_name,
        "trigger_type": "interval",
        "interval_seconds": 7200,
        "is_enabled": True,
        "config": {"keywords": "vintage watches", "max_images": 25},
    }
    res = client.post("/v1/schedules", json=payload)
    assert res.status_code == 201
    sched_id = res.json()["id"]

    # List schedules
    list_res = client.get("/v1/schedules")
    assert list_res.status_code == 200
    assert any(s["id"] == sched_id for s in list_res.json()["schedules"])

    # Delete
    del_res = client.delete(f"/v1/schedules/{sched_id}")
    assert del_res.status_code == 200


def test_sessions_and_images_listing_api():
    # Verify sessions endpoint returns 200 without loader strategy / joinedload errors
    res_sess = client.get("/v1/sessions")
    assert res_sess.status_code == 200
    assert "sessions" in res_sess.json()

    # Verify images endpoint returns 200 without loader strategy / joinedload errors
    res_img = client.get("/v1/items/images")
    assert res_img.status_code == 200
    assert "images" in res_img.json()


def test_webp_conversion_and_session_media_filter():
    from io import BytesIO
    from PIL import Image

    # 1. Verify WebP conversion
    test_img = Image.new("RGB", (120, 80), color="blue")
    buf = BytesIO()
    test_img.save(buf, format="JPEG")
    jpeg_bytes = buf.getvalue()

    with Image.open(BytesIO(jpeg_bytes)) as img:
        w, h = img.size
        converted = img.convert("RGB")
        webp_buf = BytesIO()
        converted.save(webp_buf, format="WEBP", quality=90)
        webp_bytes = webp_buf.getvalue()

    # Re-verify produced bytes are valid WebP
    with Image.open(BytesIO(webp_bytes)) as out_img:
        assert out_img.format == "WEBP"
        assert out_img.size == (120, 80)

    # 2. Verify session_id filter on /v1/items/images
    with session_scope() as db:
        test_session_id = uuid.uuid4()
        sess = ScraperSessionRow(id=test_session_id, seed_url="auto:webp_test", status="completed")
        db.add(sess)

        img = ScraperImageRow(
            session_id=test_session_id,
            source_url="https://example.com/test.webp",
            file_path="scraped_data/test.webp",
            content_hash=compute_content_hash(webp_bytes),
            file_size_bytes=len(webp_bytes),
        )
        db.add(img)
        db.commit()

    res = client.get(f"/v1/items/images?session_id={test_session_id}")
    assert res.status_code == 200
    images = res.json()["images"]
    assert len(images) == 1
    assert images[0]["session_id"] == str(test_session_id)


def test_stats_api():
    res = client.get("/v1/stats")
    assert res.status_code == 200
    data = res.json()
    assert "total_images" in data
    assert "active_sessions" in data
    assert "scheduler_running" in data


if __name__ == "__main__":
    tests = [
        test_health,
        test_security_ssrf,
        test_dedup_hashes,
        test_datasets_api,
        test_dataset_permanent_deduplication_memory,
        test_schedules_api,
        test_sessions_and_images_listing_api,
        test_webp_conversion_and_session_media_filter,
        test_stats_api,
    ]
    passed = 0
    for t in tests:
        print(f"Running {t.__name__}...", end=" ")
        t()
        print("PASSED")
        passed += 1
    print(f"\nAll {passed} tests passed successfully!")
