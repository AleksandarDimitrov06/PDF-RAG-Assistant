from collections.abc import Callable, Sequence
from uuid import UUID
from langchain_core.chat_history import BaseChatMessageHistory
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage
from sqlalchemy import delete, select
from sqlalchemy.orm import Session
from backend.database_models import ChatMessage, MessageRole
from datetime import datetime, timedelta, timezone

SessionFactory = Callable[[], Session]


class PostgresChatMessageHistory(BaseChatMessageHistory):
    def __init__(self, session_factory: SessionFactory, session_id: UUID):
        self._session_factory = session_factory
        self._session_id = session_id

    @property
    def messages(self) -> list[BaseMessage]:
        with self._session_factory() as session:
            rows = session.scalars(
                select(ChatMessage)
                .where(ChatMessage.session_id == self._session_id)
                .order_by(ChatMessage.created_at, ChatMessage.id)
            ).all()

        return [
            HumanMessage(content=row.content)
            if row.role == MessageRole.USER
            else AIMessage(content=row.content)
            for row in rows
        ]

    def add_messages(self, messages: Sequence[BaseMessage]) -> None:
        rows: list[ChatMessage] = []

        base_time = datetime.now(timezone.utc)
        for index, message in enumerate(messages):
            if isinstance(message, HumanMessage):
                role = MessageRole.USER
            elif isinstance(message, AIMessage):
                role = MessageRole.ASSISTANT
            else:
                raise TypeError(f"Unsupported chat message type: {type(message).__name__}")

            if not isinstance(message.content, str):
                raise TypeError("Only text chat messages are supported")

            rows.append(
                ChatMessage(
                    session_id=self._session_id,
                    role=role,
                    content=message.content,
                    created_at=base_time + timedelta(microseconds=index),
                )
            )

        with self._session_factory() as session:
            session.add_all(rows)
            session.commit()

    def clear(self) -> None:
        with self._session_factory() as session:
            session.execute(
                delete(ChatMessage).where(
                    ChatMessage.session_id == self._session_id
                )
            )
            session.commit()


class PostgresHistoryFactory:
    def __init__(self, session_factory: SessionFactory):
        self._session_factory = session_factory

    def __call__(self, session_id: str) -> BaseChatMessageHistory:
        return PostgresChatMessageHistory(
            self._session_factory,
            UUID(session_id),
        )