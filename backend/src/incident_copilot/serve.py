"""CLI entrypoint for uvicorn (reload disabled by default — safe in Nexus lab pods)."""

from __future__ import annotations

import os


def main() -> None:
    import uvicorn

    reload = os.environ.get("UVICORN_RELOAD", "").lower() in ("1", "true", "yes")
    host = os.environ.get("UVICORN_HOST", "0.0.0.0")
    port = int(os.environ.get("UVICORN_PORT", "8100"))
    uvicorn.run(
        "incident_copilot.app:app",
        host=host,
        port=port,
        reload=reload,
    )


if __name__ == "__main__":
    main()