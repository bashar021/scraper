from __future__ import annotations

from functools import lru_cache
import ipaddress
import socket
from urllib.parse import urlparse

_PRIVATE_NETWORKS = [
    ipaddress.ip_network("127.0.0.0/8"),
    ipaddress.ip_network("::1/128"),
    ipaddress.ip_network("10.0.0.0/8"),
    ipaddress.ip_network("172.16.0.0/12"),
    ipaddress.ip_network("192.168.0.0/16"),
    ipaddress.ip_network("169.254.0.0/16"),
    ipaddress.ip_network("0.0.0.0/8"),
    ipaddress.ip_network("fc00::/7"),
    ipaddress.ip_network("fe80::/10"),
]


@lru_cache(maxsize=2048)
def is_private_host(hostname: str) -> bool:
    """Check if hostname resolves to a private or loopback IP network."""
    if not hostname:
        return True
    host_clean = hostname.lower()
    if host_clean in ("localhost", "localhost.localdomain", "127.0.0.1", "::1"):
        return True
    try:
        addr = ipaddress.ip_address(host_clean)
        return any(addr in net for net in _PRIVATE_NETWORKS)
    except ValueError:
        pass
    try:
        for info in socket.getaddrinfo(host_clean, None):
            addr = ipaddress.ip_address(info[4][0])
            if any(addr in net for net in _PRIVATE_NETWORKS):
                return True
    except (socket.gaierror, socket.herror, OSError):
        return True  # Unable to resolve — block for safety
    return False


def is_safe_url(url: str) -> bool:
    """Verify URL has http/https scheme and points to a public, non-private host."""
    if not url:
        return False
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        return False
    hostname = parsed.hostname or ""
    return not is_private_host(hostname)
