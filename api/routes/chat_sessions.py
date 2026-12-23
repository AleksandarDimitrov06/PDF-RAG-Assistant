from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, delete
from sqlalchemy.orm import Session
from api.dependencies import get_current_user, get_database_session, get_app_dependencies, AppDependencies
from api.schemas import ChatSessionResponse, ChatMessageResponse
from backend.database_models import User, ChatSession
from uuid import UUID
from backend.database_models import ChatMessage

router = APIRouter(prefix="/sessions", tags=["sessions"])


@router.get("", response_model=list[ChatSessionResponse])
def list_sessions(
    database: Session = Depends(get_database_session),
    current_user: User = Depends(get_current_user),
) -> list[ChatSessionResponse]:
    sessions = database.scalars(
        select(ChatSession)
        .where(ChatSession.user_id == current_user.id)
        .order_by(ChatSession.created_at.desc())
    ).all()

    return [
        ChatSessionResponse(id=session.id, created_at=session.created_at)
        for session in sessions
    ]


@router.post("", response_model=ChatSessionResponse, status_code=201)
def create_session(
    database: Session = Depends(get_database_session),
    current_user: User = Depends(get_current_user),
) -> ChatSessionResponse:
    chat_session = ChatSession(user_id=current_user.id)
    database.add(chat_session)
    database.commit()
    database.refresh(chat_session)

    return ChatSessionResponse(
        id=chat_session.id,
        created_at=chat_session.created_at,
    )


@router.get("/{session_id}/messages", response_model=list[ChatMessageResponse])
def list_session_messages(
    session_id: UUID,
    database: Session = Depends(get_database_session),
    current_user: User = Depends(get_current_user),
) -> list[ChatMessageResponse]:
    chat_session = database.scalar(
        select(ChatSession).where(
            ChatSession.id == session_id,
            ChatSession.user_id == current_user.id,
        )
    )
    if chat_session is None:
        raise HTTPException(status_code=404, detail="Chat session not found")

    rows = database.scalars(
        select(ChatMessage)
        .where(ChatMessage.session_id == session_id)
        .order_by(ChatMessage.created_at, ChatMessage.id)
    ).all()

    return [
        ChatMessageResponse(
            id=row.id,
            role=row.role.value,
            content=row.content,
            created_at=row.created_at,
        )
        for row in rows
    ]



@router.post("/{session_id}/delete", status_code=204)
def delete_session(
    session_id: UUID,
    dependencies: AppDependencies = Depends(get_app_dependencies),
    database: Session = Depends(get_database_session),
    current_user: User = Depends(get_current_user),
) -> None:
    chat_session = database.scalar(
        select(ChatSession).where(
            ChatSession.id == session_id,
            ChatSession.user_id == current_user.id,
        )
    )
    if chat_session is None:
        raise HTTPException(status_code=404, detail="Chat session not found")

    session_id_str = str(session_id)
    documents = dependencies.rustfs_service.get_pdfs_from_session(session_id_str)

    dependencies.vector_service.delete_session_from_database(session_id_str)

    for document in documents:
        dependencies.rustfs_service.delete_pdf(
            session_id_str,
            document["document_hash"],
            document["filename"],
        )


    database.delete(chat_session)
    database.commit()