from __future__ import annotations

from fastapi import APIRouter
from api.routes.datasets import router as datasets_router

# Direct alias so both /v1/categories and /v1/datasets work identically
router = APIRouter(prefix="/v1/categories", tags=["categories"])

for route in datasets_router.routes:
    router.routes.append(route)
