from fastapi import APIRouter, Depends, Query, Response, HTTPException
from api.dependencies import AppDependencies, get_app_dependencies, get_current_user, get_database_session, verify_session_owner
from uuid import UUID
from backend.database_models import User
from sqlalchemy.orm import Session


router = APIRouter()

@router.get("/documents")
async def list_session_documents(
    session_id: UUID=Query(...),
    dependencies:AppDependencies = Depends(get_app_dependencies),
    database: Session = Depends(get_database_session),
    current_user: User = Depends(get_current_user),

):
    verify_session_owner(session_id, database, current_user)
    return dependencies.rustfs_service.get_pdfs_from_session(str(session_id))


@router.get("/documents/file")
async def get_document(
    session_id: UUID=Query(...),
    document_hash: str=Query(...),
    filename: str=Query(...),
    dependencies:AppDependencies = Depends(get_app_dependencies),
    database: Session = Depends(get_database_session),
    current_user: User = Depends(get_current_user),
):
    verify_session_owner(session_id, database, current_user)
    data = dependencies.rustfs_service.get_pdf_object(str(session_id), document_hash, filename)

    if data is None:
        raise HTTPException(status_code=404, detail="Document not found")
    
    return Response(content=data, media_type="application/pdf")


@router.post("/documents/file/delete")
async def delete_document(
    session_id: UUID=Query(...),
    document_hash: str=Query(...),
    filename: str=Query(...),
    dependencies:AppDependencies = Depends(get_app_dependencies),
    database: Session = Depends(get_database_session),
    current_user: User = Depends(get_current_user),
):
    verify_session_owner(session_id, database, current_user)
    
    deleted = dependencies.rustfs_service.delete_pdf(str(session_id), document_hash, filename)
    if deleted is False:
        raise HTTPException(status_code=404, detail="Document not found")
    
    dependencies.vector_service.delete_pdf_from_database(str(session_id), document_hash)

    return {"message": "Document deleted successfully"}