from fastapi import APIRouter
from api.routes.query import router as query_router
from api.routes.upload import router as upload_router
from api.routes.documents import router as document_router
from api.routes.authorization import router as auth_router
from api.routes.chat_sessions import router as chat_sessions_router

router = APIRouter()

router.include_router(query_router)
router.include_router(upload_router)
router.include_router(document_router)
router.include_router(auth_router)
router.include_router(chat_sessions_router)