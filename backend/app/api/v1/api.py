from fastapi import APIRouter

from app.api.v1.endpoints import categories, transactions, dashboard, assets, goals, imports, reports, kite, auth

router = APIRouter()

router.include_router(auth.router, prefix="/auth", tags=["auth"])
router.include_router(categories.router, prefix="/categories", tags=["categories"])
router.include_router(transactions.router, prefix="/transactions", tags=["transactions"])
router.include_router(dashboard.router, prefix="/dashboard", tags=["dashboard"])
router.include_router(assets.router, prefix="/assets", tags=["assets"])
router.include_router(goals.router, prefix="/goals", tags=["goals"])
router.include_router(imports.router, prefix="/import", tags=["import"])
router.include_router(reports.router, prefix="/reports", tags=["reports"])
router.include_router(kite.router, prefix="/kite", tags=["kite"])

