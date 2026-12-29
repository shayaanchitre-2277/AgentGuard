import logging
import time
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api.routes import router
from app.api.workspaces import router as workspace_router
from app.config import get_settings
from app.db import init_db, seed_replay_cache

logger = logging.getLogger("agentguard.api")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    init_db()
    seed_replay_cache()
    yield


app = FastAPI(
    title="AgentGuard API",
    version="0.1.0",
    description="Contract-first API for AgentGuard evaluation and tool-call guarding.",
    lifespan=lifespan,
)

settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def request_id_middleware(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    request_id = request.headers.get("X-Request-ID") or f"req-{uuid4().hex[:12]}"
    start = time.perf_counter()
    response = await call_next(request)
    duration_ms = round((time.perf_counter() - start) * 1000.0, 2)
    response.headers["X-Request-ID"] = request_id
    logger.info(
        "request_id=%s method=%s path=%s status=%s duration_ms=%s",
        request_id,
        request.method,
        request.url.path,
        response.status_code,
        duration_ms,
    )
    return response


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        headers=dict(exc.headers) if exc.headers else None,
        content={
            "error": {
                "code": exc.status_code,
                "message": exc.detail,
                "path": request.url.path,
            }
        },
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": 422,
                "message": "Validation error",
                "details": jsonable_encoder(exc.errors()),
                "path": request.url.path,
            }
        },
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled error on %s: %s", request.url.path, exc)
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": 500,
                "message": "Internal server error",
                "path": request.url.path,
            }
        },
    )


app.include_router(router)
app.include_router(workspace_router)

_STATIC_DIR = Path(__file__).resolve().parents[1] / "static"
_RESERVED_API_PREFIXES = ("api/", "v1/", "healthz", "docs", "openapi.json", "redoc")


def mount_spa_static(target_app: FastAPI, static_dir: Path = _STATIC_DIR) -> None:
    """Mount built frontend assets and SPA fallback when static_dir exists."""
    index_file = static_dir / "index.html"
    if not static_dir.is_dir() or not index_file.is_file():
        return

    assets_dir = static_dir / "assets"
    if assets_dir.is_dir():
        target_app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    resolved_root = static_dir.resolve()

    @target_app.get("/{full_path:path}", include_in_schema=False)
    async def spa_fallback(full_path: str) -> FileResponse:
        normalized = full_path.lstrip("/")
        if any(
            normalized == prefix.rstrip("/") or normalized.startswith(prefix)
            for prefix in _RESERVED_API_PREFIXES
        ):
            raise HTTPException(status_code=404, detail="Not found")

        if normalized:
            candidate = (resolved_root / normalized).resolve()
            if candidate.is_relative_to(resolved_root) and candidate.is_file():
                return FileResponse(candidate)

        return FileResponse(index_file)


mount_spa_static(app)
