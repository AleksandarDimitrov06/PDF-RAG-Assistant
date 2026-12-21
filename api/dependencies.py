from fastapi import Request, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from backend.llms import LLMsService
from backend.vectorstore import QdrantService
from backend.RAG_logic import RAGCore
from backend.RustFSService import RustFSService
from backend.embeddings import EmbeddingsService
from backend.database import DatabaseService
from sqlalchemy.orm import Session
from collections.abc import Iterator
from backend.memory import PostgresHistoryFactory
from jwt.exceptions import InvalidTokenError
from sqlalchemy import select
from backend.authorization_service import decode_access_token
from backend.database_models import User, ChatSession
from uuid import UUID



bearer_scheme = HTTPBearer(auto_error=False)

class AppDependencies:
    def __init__(self):
        self._llms_service = LLMsService()
        self._embeddings_service = EmbeddingsService()
        self._vector_service = QdrantService(embeddings=self._embeddings_service.embeddings)
        self._database_service = DatabaseService()
        self._rag_builder = RAGCore(llms_service=self._llms_service, history_factory=PostgresHistoryFactory(
            self._database_service.session_factory
        ))
        self._rustfs_service = RustFSService()



    @property
    def llms_service(self) -> LLMsService:
        return self._llms_service

    @property
    def embeddings_service(self) -> EmbeddingsService:
        return self._embeddings_service

    @property
    def vector_service(self) -> QdrantService:
        return self._vector_service

    @property
    def rag_builder(self) -> RAGCore:
        return self._rag_builder

    @property
    def rustfs_service(self) -> RustFSService:
        return self._rustfs_service

    @property
    def database_service(self) -> DatabaseService:
        return self._database_service

def get_app_dependencies(request: Request) -> AppDependencies:
    return request.app.state.dependencies

def get_database_session(dependencies: AppDependencies = Depends(get_app_dependencies)) -> Iterator[Session]:
    yield from dependencies.database_service.get_session()




def get_current_user(
        credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
        database: Session = Depends(get_database_session),
) -> User:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or missing authentication token",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if credentials is None:
        raise unauthorized

    try:
        user_id = decode_access_token(credentials.credentials)
    except InvalidTokenError as exc:
        raise unauthorized from exc

    user = database.scalar(select(User).where(User.id == user_id))
    if user is None:
        raise unauthorized

    return user


def verify_session_owner(
        session_id: UUID,
        database: Session,
        current_user: User,
):
    owned_session = database.scalar(
        select(ChatSession.id).where(
            ChatSession.id == session_id,
            ChatSession.user_id == current_user.id,
        )
    )
    if owned_session is None:
        raise HTTPException(status_code=404, detail="Chat session not found")