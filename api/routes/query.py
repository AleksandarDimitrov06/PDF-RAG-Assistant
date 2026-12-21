from fastapi import APIRouter, Depends, HTTPException
from api.dependencies import AppDependencies, get_app_dependencies, get_current_user, get_database_session, verify_session_owner
from api.schemas import QueryRequest, QueryResponse
from langchain_google_genai.chat_models import GoogleAPIError
from sqlalchemy.orm import Session
from backend.database_models import User


router = APIRouter()


@router.post("/query", response_model=QueryResponse)
async def query_rag(
    request: QueryRequest, 
    dependencies: AppDependencies = Depends(get_app_dependencies),
    database: Session = Depends(get_database_session),
    current_user: User = Depends(get_current_user),    
    ):

    verify_session_owner(request.session_id, database, current_user)
    session_id = str(request.session_id)

    try:
        retriever = dependencies.vector_service.get_retriever(session_id)
        chain = dependencies.rag_builder.build_rag_chain(retriever)

        response = chain.invoke(
            {"input": request.question},
            config={"configurable": {"session_id": session_id}},
        )
        return QueryResponse(answer=response["answer"])
    except GoogleAPIError as exc:
        raise HTTPException(status_code=503,detail=str(exc)) from exc
