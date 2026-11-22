from __future__ import annotations

import logging
from typing import Any
from urllib.parse import urljoin, urlparse
from bs4 import BeautifulSoup
import httpx
from core.security import is_safe_url

logger = logging.getLogger("omniscrape.crawler")
_MAX_LINKS_PER_PAGE = 30


def extract_image_contexts(soup: BeautifulSoup, page_url: str) -> list[dict[str, Any]]:
    """Extract all eligible <img> elements and rich surrounding context from an HTML page."""
    results: list[dict[str, Any]] = []
    seen_srcs: set[str] = set()

    for img in soup.find_all("img"):
        src = (
            img.get("src")
            or img.get("data-src")
            or img.get("data-lazy")
            or img.get("data-original")
        )
        if not src:
            srcset = img.get("srcset", "")
            if srcset:
                src = srcset.split(",")[0].strip().split()[0]
        if not src:
            continue

        if src.startswith("data:image/gif") or src.startswith("blob:"):
            continue

        abs_url = urljoin(page_url, src)
        if abs_url in seen_srcs or not is_safe_url(abs_url):
            continue
        seen_srcs.add(abs_url)

        # Parse width/height if available
        w = None
        h = None
        try:
            raw_w = img.get("width")
            w = int(raw_w) if raw_w else None
        except (ValueError, TypeError):
            pass
        try:
            raw_h = img.get("height")
            h = int(raw_h) if raw_h else None
        except (ValueError, TypeError):
            pass

        # Skip tiny image icons/spacers
        if w is not None and h is not None and (w < 30 or h < 30):
            continue

        alt = (img.get("alt", "") or img.get("title", "") or "").strip()

        # Extract parent figure caption
        figcaption = ""
        parent_fig = img.find_parent("figure")
        if parent_fig:
            cap = parent_fig.find("figcaption")
            if cap:
                figcaption = cap.get_text(strip=True)

        # Extract closest heading tag
        heading = ""
        for tag in ("h1", "h2", "h3", "h4", "h5", "h6"):
            found = img.find_previous(tag)
            if found:
                heading = found.get_text(strip=True)
                break

        results.append({
            "url": abs_url,
            "alt": alt,
            "width": w,
            "height": h,
            "figcaption": figcaption,
            "heading": heading,
            "page_url": page_url,
            "source": "crawl",
        })

    return results


def matches_keywords(ctx: dict[str, Any], keywords: list[str]) -> bool:
    """Check if image context (alt text, caption, heading, filename) contains any keyword."""
    if not keywords:
        return True
    filename = urlparse(ctx.get("url", "")).path.rsplit("/", 1)[-1].lower()
    corpus = " ".join([
        (ctx.get("alt") or "").lower(),
        (ctx.get("figcaption") or "").lower(),
        (ctx.get("heading") or "").lower(),
        filename,
    ])
    return any(kw.lower() in corpus for kw in keywords if kw.strip())


def collect_same_origin_links(soup: BeautifulSoup, page_url: str) -> list[str]:
    """Extract same-origin links to crawl deeper recursively."""
    base_parsed = urlparse(page_url)
    links: list[str] = []
    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        abs_href = urljoin(page_url, href)
        p = urlparse(abs_href)
        if p.scheme not in ("http", "https"):
            continue
        if p.netloc.lower() != base_parsed.netloc.lower():
            continue
        # Strip anchors/fragments
        clean = abs_href.split("#")[0]
        if clean and clean not in links and is_safe_url(clean):
            links.append(clean)
        if len(links) >= _MAX_LINKS_PER_PAGE:
            break
    return links
