from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import AsyncGenerator
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from api.routes.ai import router as ai_router
from api.routes.categories import router as categories_router
from api.routes.datasets import router as datasets_router
from api.routes.items import router as items_router
from api.routes.schedules import router as schedules_router
from api.routes.sessions import router as sessions_router
from api.routes.stats import router as stats_router
from api.routes.structured import router as structured_router
from config import get_settings
from core.engine import reconcile_stale_sessions
from core.scheduler import init_scheduler, shutdown_scheduler
from db.session import init_db

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("omniscrape.main")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Startup and graceful shutdown lifecycle."""
    settings = get_settings()
    logger.info("Initializing database schemas...")
    init_db()

    logger.info("Reconciling any stale sessions from previous runs...")
    reconciled = reconcile_stale_sessions()
    logger.info("Reconciled %d stale sessions.", reconciled)

    if settings.scheduler_enabled:
        logger.info("Starting background automated scheduler...")
        init_scheduler()

    yield

    logger.info("Shutting down background scheduler...")
    shutdown_scheduler()
    logger.info("OmniScrape server stopped.")


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="Production-Ready Autonomous Web, Image & Data Scraping Engine with Scheduler",
        lifespan=lifespan,
    )

    # CORS
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Routers
    app.include_router(stats_router)
    app.include_router(sessions_router)
    app.include_router(items_router)
    app.include_router(datasets_router)
    app.include_router(categories_router)
    app.include_router(schedules_router)
    app.include_router(ai_router)
    app.include_router(structured_router)

    # Mount scraped data static folder
    settings.scraped_dir.mkdir(parents=True, exist_ok=True)
    app.mount("/static/scraped", StaticFiles(directory=str(settings.scraped_dir)), name="scraped")

    @app.get("/health")
    def health_check() -> dict[str, str]:
        return {"status": "ok", "app": settings.app_name, "version": settings.app_version}

    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn
    cfg = get_settings()
    uvicorn.run("main:app", host=cfg.host, port=cfg.port, reload=cfg.app_debug)
