from __future__ import annotations

import json
import logging
from typing import Any
from urllib.parse import urljoin, urlparse
from bs4 import BeautifulSoup
import httpx
from markdownify import markdownify as md
from core.security import is_safe_url

logger = logging.getLogger("omniscrape.structured")


def extract_structured_page_data(
    html: str,
    page_url: str,
    custom_selectors: dict[str, str] | None = None,
) -> dict[str, Any]:
    """
    Extract structured page intelligence:
    - Page title, meta description, OpenGraph & Twitter tags
    - Clean Markdown content (Readability style)
    - JSON-LD structured schemas
    - Custom CSS selectors specified by user (e.g. {"price": ".price-tag", "rating": ".star-rating"})
    """
    soup = BeautifulSoup(html, "html.parser")

    # 1. Page Title
    title = ""
    title_tag = soup.find("title")
    if title_tag:
        title = title_tag.get_text(strip=True)
    if not title:
        og_title = soup.find("meta", property="og:title")
        if og_title and og_title.get("content"):
            title = str(og_title["content"]).strip()

    # 2. Meta Tags (description, author, canonical, keywords)
    meta_desc = ""
    desc_tag = soup.find("meta", attrs={"name": "description"}) or soup.find("meta", property="og:description")
    if desc_tag and desc_tag.get("content"):
        meta_desc = str(desc_tag["content"]).strip()

    canonical = ""
    canonical_tag = soup.find("link", rel="canonical")
    if canonical_tag and canonical_tag.get("href"):
        canonical = urljoin(page_url, str(canonical_tag["href"]))

    # 3. OpenGraph & Twitter Card
    og_data: dict[str, str] = {}
    for tag in soup.find_all("meta"):
        prop = tag.get("property") or tag.get("name") or ""
        content = tag.get("content") or ""
        if prop.startswith("og:") or prop.startswith("twitter:"):
            og_data[prop] = content

    # 4. JSON-LD Schemas
    json_ld_schemas: list[dict[str, Any]] = []
    for script in soup.find_all("script", type="application/ld+json"):
        try:
            parsed = json.loads(script.string or "")
            if isinstance(parsed, dict):
                json_ld_schemas.append(parsed)
            elif isinstance(parsed, list):
                json_ld_schemas.extend(p for p in parsed if isinstance(p, dict))
        except Exception:
            continue

    # 5. Extract Custom CSS Selectors
    custom_fields: dict[str, Any] = {}
    if custom_selectors:
        for field_name, selector in custom_selectors.items():
            if not selector.strip():
                continue
            try:
                elements = soup.select(selector)
                if len(elements) == 1:
                    custom_fields[field_name] = elements[0].get_text(strip=True)
                elif len(elements) > 1:
                    custom_fields[field_name] = [el.get_text(strip=True) for el in elements]
                else:
                    custom_fields[field_name] = None
            except Exception as exc:
                custom_fields[field_name] = f"Error: {exc}"

    # 6. Clean Body Markdown & Text
    # Strip script, style, nav, footer, iframe to keep core content clean
    soup_clean = BeautifulSoup(html, "html.parser")
    for el in soup_clean(["script", "style", "nav", "footer", "iframe", "noscript", "svg"]):
        el.decompose()

    # Find primary content container if present (article, main, or body)
    main_el = soup_clean.find("article") or soup_clean.find("main") or soup_clean.find("body") or soup_clean
    clean_html = str(main_el)
    markdown_content = md(clean_html, heading_style="ATX", strip=["img"])
    # Clean text
    clean_text = " ".join(main_el.get_text(separator=" ", strip=True).split())

    return {
        "url": page_url,
        "title": title,
        "description": meta_desc,
        "canonical": canonical,
        "opengraph": og_data,
        "json_ld": json_ld_schemas,
        "markdown": markdown_content.strip() if markdown_content else "",
        "clean_text": clean_text[:10000] if clean_text else "",
        "custom_fields": custom_fields,
    }
