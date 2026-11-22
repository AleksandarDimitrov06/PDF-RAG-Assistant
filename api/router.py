from fastapi import APIRouter
from api.routes.query import router as query_router
from api.routes.upload import router as upload_router
from api.routes.documents import router as document_router

router = APIRouter()

router.include_router(query_router)
router.include_router(upload_router)
router.include_router(document_router)