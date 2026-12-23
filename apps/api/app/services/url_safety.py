from __future__ import annotations

import ipaddress
import socket
from urllib.parse import urlparse

_BLOCKED_HOST_SUFFIXES = (".local", ".internal", ".localhost", ".home.arpa")
_BLOCKED_HOSTS = {"localhost", "metadata.google.internal", "metadata", "instance-data"}


def _is_public_ip(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    return not (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
        or (isinstance(ip, ipaddress.IPv6Address) and ip.is_site_local)
    )


def validate_public_url(url: str, *, allow_http: bool = True) -> str:
    """Reject SSRF-prone URLs: non-http schemes, credentials, and private/internal hosts."""
    cleaned = (url or "").strip()
    if not cleaned:
        raise ValueError("A URL is required.")
    parsed = urlparse(cleaned)
    schemes = {"http", "https"} if allow_http else {"https"}
    if parsed.scheme.lower() not in schemes:
        raise ValueError("Only http:// and https:// URLs are allowed.")
    if parsed.username or parsed.password:
        raise ValueError("URLs with embedded credentials are not allowed.")
    host = (parsed.hostname or "").strip().lower().rstrip(".")
    if not host:
        raise ValueError("The URL must include a hostname.")
    if host in _BLOCKED_HOSTS or any(host.endswith(suffix) for suffix in _BLOCKED_HOST_SUFFIXES):
        raise ValueError("URL points to a private or internal host.")
    # Literal IP check first (including metadata endpoints).
    try:
        literal = ipaddress.ip_address(host)
        if not _is_public_ip(literal):
            raise ValueError("URL points to a private or internal address.")
        return cleaned
    except ValueError as exc:
        if "private or internal" in str(exc):
            raise
    port = parsed.port or (443 if parsed.scheme.lower() == "https" else 80)
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise ValueError("The hostname could not be resolved.") from exc
    if not infos:
        raise ValueError("The hostname could not be resolved.")
    for info in infos:
        sockaddr = info[4]
        try:
            address = ipaddress.ip_address(sockaddr[0])
        except ValueError:
            raise ValueError("The hostname resolved to an invalid address.")
        if not _is_public_ip(address):
            raise ValueError("URL resolves to a private or internal address.")
    return cleaned
