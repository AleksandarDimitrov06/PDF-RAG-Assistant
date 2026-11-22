from fastapi import APIRouter, Depends, HTTPException, Query
from api.dependencies import AppDependencies, get_app_dependencies

router = APIRouter()

@router.get("/documents")
async def list_session_documents(
    session_id: str=Query(...),
    dependencies:AppDependencies = Depends(get_app_dependencies),
):
    return dependencies.rustfs_service.get_pdfs_from_session(session_id)