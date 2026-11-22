from __future__ import annotations

import urllib.robotparser
from urllib.parse import urlparse
import httpx
from core.security import is_safe_url

_robots_cache: dict[str, str | None] = {}
_DEFAULT_UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
)


def is_robots_allowed(url: str, client: httpx.Client, user_agent: str = _DEFAULT_UA) -> bool:
    """Fetch and cache robots.txt per host. Fail-open if fetch or parse fails."""
    parsed = urlparse(url)
    host = parsed.netloc
    scheme = parsed.scheme or "https"
    if not host:
        return True

    if host not in _robots_cache:
        robots_url = f"{scheme}://{host}/robots.txt"
        text: str | None = None
        try:
            if is_safe_url(robots_url):
                res = client.get(robots_url, timeout=5.0, follow_redirects=True)
                if res.status_code < 400:
                    text = res.text
        except Exception:
            text = None
        _robots_cache[host] = text

    robots_text = _robots_cache[host]
    if robots_text is None:
        return True
    try:
        rp = urllib.robotparser.RobotFileParser()
        rp.parse(robots_text.splitlines())
        return rp.can_fetch(user_agent, url)
    except Exception:
        return True
