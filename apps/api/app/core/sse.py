from __future__ import annotations

import json
from typing import Any


def sse_line(event: str | None, data: Any) -> str:
    """Format one Server-Sent Event frame. JSON encoding guarantees a single `data:` line."""
    lines: list[str] = []
    if event:
        lines.append(f"event: {event}")
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    lines.append(f"data: {payload}")
    return "\n".join(lines) + "\n\n"


def sse_comment(text: str = "keepalive") -> str:
    return f": {text}\n\n"


SSE_HEADERS = {
    "Cache-Control": "no-cache, no-transform",
    "X-Accel-Buffering": "no",
}
