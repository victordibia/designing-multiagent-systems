"""
Origin check for the WebUI API.

The server runs on the developer's machine and can start agents, tools and MCP
servers, so a page on another site must not be able to call it. Browsers attach
an ``Origin`` header to such calls; command-line clients do not send one and
are not affected.
"""

import re
from typing import List, Optional
from urllib.parse import urlsplit

from starlette.datastructures import Headers
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

# Any port on this machine, so a Vite dev server can call the API.
LOCAL_ORIGIN_REGEX = r"^https?://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$"


class OriginCheckMiddleware:
    """Reject API calls that a browser sends on behalf of another site."""

    def __init__(
        self, app: ASGIApp, allowed_origins: Optional[List[str]] = None
    ) -> None:
        """Initialize the check.

        Args:
            app: The wrapped ASGI application
            allowed_origins: Extra origins to accept; ``["*"]`` accepts all
        """
        self.app = app
        self.allowed_origins = allowed_origins or []

    def _is_allowed(self, headers: Headers) -> bool:
        origin = headers.get("origin")
        if origin is None or "*" in self.allowed_origins:
            return True
        # Set by the browser, so a page cannot forge it. Covers proxies that
        # rewrite the Host header.
        if headers.get("sec-fetch-site") == "same-origin":
            return True
        return (
            origin in self.allowed_origins
            or re.match(LOCAL_ORIGIN_REGEX, origin) is not None
            or urlsplit(origin).netloc == headers.get("host")
        )

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http" and scope["path"].startswith("/api/"):
            headers = Headers(scope=scope)
            if not self._is_allowed(headers):
                response = JSONResponse(
                    {
                        "detail": f"Requests from {headers.get('origin')} are not "
                        "allowed. Add it to cors_origins to allow it."
                    },
                    status_code=403,
                )
                await response(scope, receive, send)
                return
        await self.app(scope, receive, send)
