from __future__ import annotations

import json
import logging
import re
import time
from typing import Any, Callable, NamedTuple
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse
import httpx
from bs4 import BeautifulSoup
from core.security import is_safe_url

logger = logging.getLogger("omniscrape.harvesters")

# Standard desktop headers
_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}


def harvest_bing(
    client: httpx.Client,
    query: str,
    offset: int,
    count: int = 35,
) -> tuple[list[dict[str, Any]], int]:
    """Fetch high-res direct image links from Bing Images async endpoint."""
    url = "https://www.bing.com/images/async"
    params = {"q": query, "first": str(offset), "count": str(count), "mmasync": "1"}
    try:
        resp = client.get(url, params=params, headers=_HEADERS, timeout=12.0)
        if resp.status_code != 200:
            return [], offset
        soup = BeautifulSoup(resp.text, "html.parser")
        results: list[dict[str, Any]] = []
        for a in soup.find_all("a", class_="iusc"):
            m = a.get("m")
            if not m:
                continue
            try:
                data = json.loads(m)
                murl = data.get("murl")
                if murl and is_safe_url(murl):
                    results.append({
                        "url": murl,
                        "alt": data.get("t", "") or query,
                        "page_url": data.get("purl", ""),
                        "source": "bing",
                        "heading": query,
                    })
            except Exception:
                continue
        return results, offset + max(len(results), count)
    except Exception as exc:
        logger.debug("Bing harvest error: %s", exc)
        return [], offset


def harvest_wikimedia(
    client: httpx.Client,
    query: str,
    offset: int,
    limit: int = 50,
) -> tuple[list[dict[str, Any]], int]:
    """Fetch high-resolution bitmap media from Wikimedia Commons API."""
    url = "https://commons.wikimedia.org/w/api.php"
    params = {
        "action": "query",
        "generator": "search",
        "gsrsearch": f"filetype:bitmap {query}",
        "gsrnamespace": "6",
        "gsrlimit": str(limit),
        "gsroffset": str(offset),
        "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata",
        "format": "json",
    }
    try:
        resp = client.get(url, params=params, headers=_HEADERS, timeout=12.0)
        if resp.status_code != 200:
            return [], offset
        data = resp.json()
        pages = data.get("query", {}).get("pages", {})
        results: list[dict[str, Any]] = []
        for _, pdata in pages.items():
            infos = pdata.get("imageinfo", [])
            if not infos:
                continue
            info = infos[0]
            iurl = info.get("url")
            if iurl and is_safe_url(iurl):
                meta = info.get("extmetadata") or {}
                results.append({
                    "url": iurl,
                    "alt": pdata.get("title", "") or query,
                    "width": info.get("width"),
                    "height": info.get("height"),
                    "source": "wikimedia",
                    "license": (meta.get("LicenseShortName") or {}).get("value"),
                    "license_url": (meta.get("LicenseUrl") or {}).get("value"),
                    "heading": query,
                })
        return results, offset + max(len(results), limit)
    except Exception as exc:
        logger.debug("Wikimedia harvest error: %s", exc)
        return [], offset


def harvest_openverse(
    client: httpx.Client,
    query: str,
    offset: int,
    step: int = 20,
) -> tuple[list[dict[str, Any]], int]:
    """Fetch Creative Commons images from Openverse API (free, open access)."""
    url = "https://api.openverse.org/v1/images/"
    params = {"q": query, "page": offset // step + 1, "page_size": step}
    try:
        resp = client.get(url, params=params, headers=_HEADERS, timeout=12.0)
        if resp.status_code != 200:
            return [], offset
        data = resp.json()
        results: list[dict[str, Any]] = []
        for r in data.get("results", []):
            iurl = r.get("url")
            if not iurl or not is_safe_url(iurl):
                continue
            results.append({
                "url": iurl,
                "alt": r.get("title") or query,
                "page_url": r.get("foreign_landing_url"),
                "source": "openverse",
                "license": r.get("license"),
                "license_url": r.get("license_url"),
                "heading": query,
            })
        return results, offset + step
    except Exception as exc:
        logger.debug("Openverse harvest error: %s", exc)
        return [], offset


_DDG_VQD_RE = re.compile(r'vqd=["\']?([\d-]+)')


def harvest_duckduckgo(
    client: httpx.Client,
    query: str,
    offset: int,
    step: int = 50,
) -> tuple[list[dict[str, Any]], int]:
    """Fetch images via DuckDuckGo search endpoint."""
    try:
        token_resp = client.get("https://duckduckgo.com/", params={"q": query}, headers=_HEADERS, timeout=10.0)
        if token_resp.status_code != 200:
            return [], offset
        match = _DDG_VQD_RE.search(token_resp.text or "")
        if not match:
            return [], offset
        vqd = match.group(1)
        resp = client.get(
            "https://duckduckgo.com/i.js",
            params={
                "l": "us-en",
                "o": "json",
                "q": query,
                "vqd": vqd,
                "f": "",
                "p": "1",
                "s": str(offset),
            },
            headers={"Referer": "https://duckduckgo.com/", **_HEADERS},
            timeout=12.0,
        )
        if resp.status_code != 200:
            return [], offset
        data = resp.json()
        results: list[dict[str, Any]] = []
        for r in data.get("results", []):
            iurl = r.get("image")
            if not iurl or not is_safe_url(iurl):
                continue
            results.append({
                "url": iurl,
                "alt": r.get("title") or query,
                "page_url": r.get("url"),
                "source": "duckduckgo",
                "width": r.get("width"),
                "height": r.get("height"),
                "heading": query,
            })
        return results, offset + step
    except Exception as exc:
        logger.debug("DuckDuckGo harvest error: %s", exc)
        return [], offset


_FLICKR_LICENSES: dict[str, tuple[str, str]] = {
    "1": ("CC BY-NC-SA 2.0", "https://creativecommons.org/licenses/by-nc-sa/2.0/"),
    "2": ("CC BY-NC 2.0", "https://creativecommons.org/licenses/by-nc/2.0/"),
    "3": ("CC BY-NC-ND 2.0", "https://creativecommons.org/licenses/by-nc-nd/2.0/"),
    "4": ("CC BY 2.0", "https://creativecommons.org/licenses/by/2.0/"),
    "5": ("CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0/"),
    "6": ("CC BY-ND 2.0", "https://creativecommons.org/licenses/by-nd/2.0/"),
    "9": ("CC0 1.0 (Public Domain)", "https://creativecommons.org/publicdomain/zero/1.0/"),
    "10": ("Public Domain Mark 1.0", "https://creativecommons.org/publicdomain/mark/1.0/"),
}


def harvest_flickr(
    client: httpx.Client,
    query: str,
    offset: int,
    step: int = 50,
    api_key: str = "",
) -> tuple[list[dict[str, Any]], int]:
    """Fetch Creative Commons photos from Flickr REST API."""
    if not api_key:
        return [], offset
    url = "https://api.flickr.com/services/rest/"
    params = {
        "method": "flickr.photos.search",
        "api_key": api_key,
        "text": query,
        "license": "1,2,3,4,5,6,9,10",
        "content_type": "1",
        "media": "photos",
        "extras": "url_l,url_o,license,owner_name",
        "per_page": str(step),
        "page": str(offset // step + 1),
        "format": "json",
        "nojsoncallback": "1",
    }
    try:
        resp = client.get(url, params=params, timeout=12.0)
        if resp.status_code != 200:
            return [], offset
        data = resp.json()
        results: list[dict[str, Any]] = []
        for p in data.get("photos", {}).get("photo", []):
            iurl = p.get("url_l") or p.get("url_o")
            if not iurl or not is_safe_url(iurl):
                continue
            lic_name, lic_url = _FLICKR_LICENSES.get(str(p.get("license")), (None, None))
            results.append({
                "url": iurl,
                "alt": p.get("title") or query,
                "page_url": f"https://www.flickr.com/photos/{p.get('owner')}/{p.get('id')}",
                "source": "flickr",
                "license": lic_name,
                "license_url": lic_url,
                "heading": query,
            })
        return results, offset + step
    except Exception as exc:
        logger.debug("Flickr harvest error: %s", exc)
        return [], offset


def is_google_image_search_url(url: str) -> bool:
    parsed = urlparse(url)
    hostname = (parsed.hostname or "").lower()
    params = parse_qs(parsed.query)
    return (
        (hostname == "google.com" or hostname.endswith(".google.com"))
        and parsed.path == "/search"
        and (params.get("udm") == ["2"] or params.get("tbm") == ["isch"])
    )


def build_google_images_url(query: str) -> str:
    params = {"q": query, "udm": "2"}
    return f"https://www.google.com/search?{urlencode(params)}"


def harvest_google_browser(
    *,
    seed_url: str,
    max_images: int = 100,
    max_pages: int = 5,
    headless: bool = True,
    executable_path: str = "",
    stop_event: Any = None,
) -> tuple[list[dict[str, Any]], int]:
    """Launch headless Chromium via Playwright with stealth evasions and scroll down."""
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        logger.warning("Playwright not installed, skipping Google browser harvest.")
        return [], 0

    contexts: list[dict[str, Any]] = []
    try:
        with sync_playwright() as p:
            launch_args = {
                "headless": headless,
                "args": [
                    "--disable-blink-features=AutomationControlled",
                    "--no-sandbox",
                    "--window-size=1440,900",
                ],
            }
            if executable_path:
                launch_args["executable_path"] = executable_path

            browser = p.chromium.launch(**launch_args)
            context = browser.new_context(
                viewport={"width": 1440, "height": 900},
                user_agent=_HEADERS["User-Agent"],
                locale="en-US",
            )
            # Remove webdriver navigator flag
            context.add_init_script("Object.defineProperty(navigator, 'webdriver', {get: () => undefined});")
            page = context.new_page()
            page.goto(seed_url, wait_until="load", timeout=40000)

            # Scroll multiple pages to load lazy images
            for _ in range(max_pages):
                if stop_event and stop_event.is_set():
                    break
                page.evaluate(
                    """async () => {
                        window.scrollTo({top: document.body.scrollHeight, behavior: 'smooth'});
                        await new Promise(r => setTimeout(r, 800));
                    }"""
                )
                page.wait_for_timeout(1000)

            raw_imgs = page.evaluate(
                """() => Array.from(document.images).map(img => {
                    const src = img.currentSrc || img.src || img.getAttribute('data-src') || '';
                    return {
                        url: src,
                        alt: img.alt || img.title || '',
                        width: img.naturalWidth || img.width || 0,
                        height: img.naturalHeight || img.height || 0,
                    };
                })"""
            )
            seen: set[str] = set()
            for item in raw_imgs:
                url = item.get("url") or ""
                if (
                    not url
                    or url.startswith(("data:", "blob:"))
                    or url in seen
                    or int(item.get("width") or 0) < 40
                    or int(item.get("height") or 0) < 40
                    or not is_safe_url(url)
                ):
                    continue
                seen.add(url)
                contexts.append({
                    "url": url,
                    "alt": item.get("alt", ""),
                    "page_url": seed_url,
                    "source": "google",
                    "width": item.get("width"),
                    "height": item.get("height"),
                })
                if len(contexts) >= max_images:
                    break
            browser.close()
    except Exception as exc:
        logger.warning("Playwright Google crawl error: %s", exc)

    return contexts, 1


class SourceSpec(NamedTuple):
    name: str
    harvester: Callable[..., tuple[list[dict[str, Any]], int]]
    step: int


SOURCE_REGISTRY: dict[str, SourceSpec] = {
    "bing": SourceSpec("bing", harvest_bing, 35),
    "wikimedia": SourceSpec("wikimedia", harvest_wikimedia, 50),
    "openverse": SourceSpec("openverse", harvest_openverse, 20),
    "duckduckgo": SourceSpec("duckduckgo", harvest_duckduckgo, 50),
    "flickr": SourceSpec("flickr", harvest_flickr, 50),
}
