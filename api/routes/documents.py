from fastapi import APIRouter, Depends, Query, Response, HTTPException
from api.dependencies import AppDependencies, get_app_dependencies

router = APIRouter()

@router.get("/documents")
async def list_session_documents(
    session_id: str=Query(...),
    dependencies:AppDependencies = Depends(get_app_dependencies),
):
    return dependencies.rustfs_service.get_pdfs_from_session(session_id)


@router.get("/documents/file")
async def get_document(
    session_id: str=Query(...),
    document_hash: str=Query(...),
    filename: str=Query(...),
    dependencies:AppDependencies = Depends(get_app_dependencies),
):
    data = dependencies.rustfs_service.get_pdf_object(session_id, document_hash, filename)

    if data is None:
        raise HTTPException(status_code=404, detail="Document not found")
    
    return Response(content=data, media_type="application/pdf")


@router.post("/documents/file/delete")
async def delete_document(
    session_id: str=Query(...),
    document_hash: str=Query(...),
    filename: str=Query(...),
    dependencies:AppDependencies = Depends(get_app_dependencies),
):
    deleted = dependencies.rustfs_service.delete_pdf(session_id, document_hash, filename)
    if deleted is False:
        raise HTTPException(status_code=404, detail="Document not found")
    
    dependencies.vector_service.delete_pdf_from_database(session_id, document_hash)

    return {"message": "Document deleted successfully"}