from __future__ import annotations

import hashlib
from io import BytesIO
import numpy as np
from PIL import Image, UnidentifiedImageError


def compute_content_hash(data: bytes) -> str:
    """Compute combined SHA256 hex digest for exact deduplication."""
    return hashlib.sha256(data).hexdigest()


def compute_phash(data: bytes) -> str | None:
    """64-bit difference hash (dHash) as 16-character hex string for near-duplicate detection."""
    try:
        with Image.open(BytesIO(data)) as img:
            gray = img.convert("L").resize((9, 8), Image.Resampling.LANCZOS)
        arr = np.asarray(gray, dtype=np.int16)
        # Compare adjacent pixels horizontally: 8 rows * 8 comparisons = 64 bits
        bits = (arr[:, 1:] > arr[:, :-1]).flatten()
        value = 0
        for b in bits:
            value = (value << 1) | int(b)
        return f"{value:016x}"
    except (UnidentifiedImageError, OSError, ValueError, Exception):
        return None


def hamming_distance(hash1: str | None, hash2: str | None) -> int:
    """Calculate the Hamming distance between two 16-hex-character hashes."""
    if not hash1 or not hash2 or len(hash1) != len(hash2):
        return 1_000_000
    try:
        return bin(int(hash1, 16) ^ int(hash2, 16)).count("1")
    except ValueError:
        return 1_000_000


def is_near_duplicate(candidate_phash: str | None, existing_phashes: list[str], threshold: int = 6) -> bool:
    """Return True if candidate_phash has Hamming distance <= threshold against any existing phash."""
    if not candidate_phash:
        return False
    for existing in existing_phashes:
        if hamming_distance(candidate_phash, existing) <= threshold:
            return True
    return False
